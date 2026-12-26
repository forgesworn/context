// Shows where coding-session input goes, from Claude Code and Codex logs in folders
// the operator names. Reads counters, model and tool names, and matches Bash commands
// against waiting patterns. Prints totals, never content.
import { closeSync, constants, fstatSync, openSync, readdirSync, readSync, realpathSync } from 'node:fs'
import { isAbsolute, join, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { escapeTerminalText } from './workspace-activity-render.js'

const LONG_SESSION = 300
const MAX_LINE = 256 * 1024 * 1024
const usage = 'Use usage sessions --claude ABS and/or --codex ABS [--since DATE] [--until DATE] [--split DATE] [--ceiling TOKENS] [--format text|json] [--names]. Dates are UTC: YYYY-MM-DD or YYYY-MM-DDTHH:MM:SSZ.'

type Host = 'claude' | 'codex'
/** One run of the model over a context. A response can contain several. */
interface Call { at: number; context: number; cached: number; output: number; model: string; effort: string }
interface Response { at: number; tools: number; waiting: boolean; input: number }
interface Session { log: string; start: number; agent: boolean; forked: boolean; calls: Call[]; responses: Response[]; advisor: Call[] }
interface Problems { unreadableLogs: number; unreadableLines: number; unknownUsage: number }

/** Yields whole lines without decoding them; most log bytes are never looked at again. */
export function* logLines(fd: number, size = 1 << 23): Generator<Buffer> {
  let buffer = Buffer.allocUnsafe(size), held = 0
  for (;;) {
    if (held === buffer.length) {
      if (held >= MAX_LINE) throw new Error('log line is too long')
      buffer = Buffer.concat([buffer], held * 2)
    }
    const read = readSync(fd, buffer, held, buffer.length - held, null)
    const filled = buffer.subarray(0, held + read)
    if (!read) {
      if (held) yield filled
      return
    }
    let start = 0
    for (let end = filled.indexOf(10, held); end !== -1; end = filled.indexOf(10, start)) {
      yield filled.subarray(start, end)
      start = end + 1
    }
    held = filled.length - start
    filled.copy(buffer, 0, start)
  }
}

function findLogs(root: string): string[] {
  const logs: string[] = [], pending = [root]
  for (let directory = pending.pop(); directory !== undefined; directory = pending.pop()) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      // Dirent types describe the entry itself, so links are never followed.
      if (entry.isDirectory()) pending.push(path)
      else if (entry.isFile() && entry.name.endsWith('.jsonl')) logs.push(path)
    }
  }
  return logs.sort()
}

const label = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_.:/@[\]-]{1,80}$/.test(value) ? value : 'unknown'
const total = (...values: unknown[]) => values.reduce<number | null>((sum, value) =>
  sum !== null && Number.isSafeInteger(value) && (value as number) >= 0 ? sum + (value as number) : null, 0)

function claudeCall(usage: any, at: number, model: unknown, effort: unknown): Call | null {
  const context = total(usage?.input_tokens, usage?.cache_read_input_tokens, usage?.cache_creation_input_tokens)
  const output = total(usage?.output_tokens)
  return context === null || output === null ? null
    : { at, context, cached: usage.cache_read_input_tokens, output, model: label(model), effort: label(effort) }
}

const WAITING_TOOLS = new Set(['BashOutput', 'TaskOutput', 'Monitor', 'ScheduleWakeup', 'ReadNotifications'])
const WAITING_COMMAND = /\bsleep\s+\d|\bgh\s+(?:run\s+(?:watch|view|list)|pr\s+(?:checks|view|status))\b/
const isWaiting = (tool: any) => WAITING_TOOLS.has(tool.name) || (tool.name === 'Bash' && WAITING_COMMAND.test(String(tool.input?.command)))

const USAGE = Buffer.from('"usage"'), TIMESTAMP = /"timestamp":\s*"([^"]{10,40})"/

function readClaude(lines: Iterable<Buffer>, session: Session, seen: Set<string>, problems: Problems) {
  // A response is logged once per content block, each time with the same counters.
  const responses = new Map<string, { record: any; tools: any[] }>()
  for (const line of lines) {
    if (Number.isNaN(session.start)) session.start = Date.parse(TIMESTAMP.exec(line.toString('utf8', 0, 65536))?.[1] ?? '')
    if (!line.includes(USAGE)) continue
    let record
    try { record = JSON.parse(line.toString()) } catch { problems.unreadableLines++; continue }
    const message = record?.message
    if (record?.type !== 'assistant' || typeof message?.id !== 'string' || !message.usage || message.model === '<synthetic>') continue
    const response = responses.get(message.id) ?? { record, tools: [] }
    if (!responses.size) session.agent = record.isSidechain === true
    response.record = record
    if (Array.isArray(message.content)) response.tools.push(...message.content.filter((block: any) => block?.type === 'tool_use'))
    responses.set(message.id, response)
  }
  for (const [id, { record, tools }] of responses) {
    // A resumed or branched session can copy earlier responses into its own log.
    if (seen.has(id)) continue
    seen.add(id)
    const { message, effort } = record, at = Date.parse(record.timestamp)
    // The totals add up every pass, so an advised response would look twice its real size.
    const parts = Array.isArray(message.usage.iterations) ? message.usage.iterations : []
    const passes = parts.filter((part: any) => part?.type === 'message')
    const calls = (passes.length ? passes : [message.usage]).map((part: any) => claudeCall(part, at, message.model, effort))
    const advisor = parts.filter((part: any) => part?.type === 'advisor_message').map((part: any) => claudeCall(part, at, part.model, null))
    if ([...calls, ...advisor].includes(null) || Number.isNaN(at)) { problems.unknownUsage++; continue }
    session.calls.push(...calls)
    session.advisor.push(...advisor)
    session.responses.push({ at, tools: tools.length, waiting: tools.length > 0 && tools.every(isWaiting),
      input: calls.reduce((sum: number, call: Call) => sum + call.context, 0) })
  }
}

function readCodex(lines: Iterable<Buffer>, session: Session, problems: Problems) {
  let model: unknown, effort: unknown, previous: number | null = null, described = false
  for (const line of lines) {
    const kind = /"type":\s*"(session_meta|turn_context|token_count)"/.exec(line.toString('latin1', 0, 200))?.[1]
    if (!kind) continue
    let record
    try { record = JSON.parse(line.toString()) } catch { problems.unreadableLines++; continue }
    const payload = record.payload ?? {}
    if (kind === 'session_meta') {
      // A forked session repeats its parent's description after its own.
      if (described) continue
      described = true
      session.start = Date.parse(record.timestamp)
      session.agent = Boolean(payload.parent_thread_id) || typeof payload.source === 'object'
      session.forked = Boolean(payload.forked_from_id)
    } else if (kind === 'turn_context') {
      model = payload.model
      effort = payload.effort
    } else if (payload.info) {
      // Status updates repeat the last counters without a new model call.
      const cumulative = total(payload.info.total_token_usage?.total_tokens), last = payload.info.last_token_usage
      if (cumulative !== null && cumulative === previous) continue
      previous = cumulative
      const at = Date.parse(record.timestamp), context = total(last?.input_tokens), cached = total(last?.cached_input_tokens), output = total(last?.output_tokens)
      if (cumulative === null || context === null || cached === null || output === null || Number.isNaN(at)) { problems.unknownUsage++; continue }
      session.calls.push({ at, context, cached, output, model: label(model), effort: label(effort) })
    }
  }
}

export interface SessionOptions { claude?: string; codex?: string; since?: number; until?: number; split?: number; ceiling?: number; names?: boolean }

function readSessions(host: Host, folder: string, since: number, problems: Problems): Session[] {
  const root = realpathSync(folder), seen = new Set<string>()
  return findLogs(root).flatMap((path) => {
    const session: Session = { log: relative(root, path), start: NaN, agent: false, forked: false, calls: [], responses: [], advisor: [] }
    try {
      const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW)
      try {
        if (fstatSync(fd).mtimeMs < since) return []
        if (host === 'claude') readClaude(logLines(fd), session, seen, problems)
        else readCodex(logLines(fd), session, problems)
      } finally { closeSync(fd) }
    } catch { problems.unreadableLogs++ }
    return session
  })
}

const sum = <T>(items: T[], value: (item: T) => number) => items.reduce((all, item) => all + value(item), 0)

function shares(calls: Call[], key: 'model' | 'effort') {
  const groups = new Map<string, { calls: number; input: number }>()
  for (const call of calls) {
    const group = groups.get(call[key]) ?? { calls: 0, input: 0 }
    group.calls++
    group.input += call.context
    groups.set(call[key], group)
  }
  return [...groups].map(([name, group]) => ({ name, ...group })).sort((a, b) => b.input - a.input)
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1
  if (!sorted.length) return null
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

function summarise(host: Host, started: 'any' | 'before' | 'after', sessions: Session[], ceiling: number, since: number, names: boolean) {
  const calls = sessions.flatMap(session => session.calls), responses = sessions.flatMap(session => session.responses)
  const advisor = sessions.flatMap(session => session.advisor), main = sessions.filter(session => !session.agent)
  const long = main.filter(session => session.calls.length > LONG_SESSION)
  const input = (session: Session) => sum(session.calls, call => call.context)
  // Claude logs say which tools each response used; Codex logs are not read for that.
  const tools = host === 'codex' ? null : {
    responses: responses.length, singleTool: responses.filter(response => response.tools === 1).length,
    waitingInput: sum(responses.filter(response => response.waiting), response => response.input),
  }
  return {
    host, started, sessions: main.length, agents: sessions.length - main.length, calls: calls.length,
    input: sum(calls, call => call.context), cachedInput: sum(calls, call => call.cached), output: sum(calls, call => call.output),
    sessionInput: sum(main, input),
    aboveCeiling: { calls: calls.filter(call => call.context > ceiling).length, input: sum(calls, call => Math.max(0, call.context - ceiling)) },
    longSessions: { sessions: long.length, input: sum(long, input) },
    // A session already running when the window opens has no first call to measure.
    medianFirstCall: median(main.filter(session => !session.forked && session.start >= since).map(session => session.calls[0].context)),
    tools, advisor: { calls: advisor.length, input: sum(advisor, call => call.context), output: sum(advisor, call => call.output) },
    models: shares(calls, 'model'), efforts: shares(calls, 'effort'),
    largest: [...main].sort((a, b) => input(b) - input(a)).slice(0, 5).map(session => ({
      started: Number.isNaN(session.start) ? null : new Date(session.start).toISOString(), calls: session.calls.length, input: input(session),
      peakContext: session.calls.reduce((peak, call) => Math.max(peak, call.context), 0), ...(names && { log: session.log }),
    })),
  }
}

export function reportSessions(options: SessionOptions) {
  const { since = -Infinity, until = Infinity, split, ceiling = 200_000, names = false } = options
  const problems: Problems = { unreadableLogs: 0, unreadableLines: 0, unknownUsage: 0 }
  const within = ({ at }: { at: number }) => at >= since && at < until
  const groups = (['claude', 'codex'] as const).flatMap((host) => {
    const folder = options[host]
    if (folder === undefined) return []
    const sessions = readSessions(host, folder, since, problems).map(session => ({ ...session, calls: session.calls.filter(within),
      responses: session.responses.filter(within), advisor: session.advisor.filter(within) })).filter(session => session.calls.length)
    const summary = (started: 'any' | 'before' | 'after', chosen: Session[]) => summarise(host, started, chosen, ceiling, since, names)
    if (split === undefined) return [summary('any', sessions)]
    return [summary('before', sessions.filter(session => !(session.start >= split))), summary('after', sessions.filter(session => session.start >= split))]
  })
  const date = (time: number | undefined) => time === undefined || !Number.isFinite(time) ? null : new Date(time).toISOString()
  return { schema: 'context-usage-sessions-v1', since: date(since), until: date(until), split: date(split), ceiling, groups, problems }
}

const plural = (count: number, noun: string) => `${count.toLocaleString('en-GB')} ${noun}${count === 1 ? '' : 's'}`
function tokens(count: number) {
  if (count < 1000) return String(count)
  const [size, unit] = count >= 999.5e6 ? [1e9, 'B'] : count >= 999.5e3 ? [1e6, 'M'] : [1e3, 'K']
  const value = count / size
  return value.toFixed(value < 9.95 ? 1 : 0) + unit
}
function percent(part: number, whole: number) {
  const value = whole ? 100 * part / whole : 0
  return value > 0 && value < 0.5 ? 'under 1%' : Math.round(value) + '%'
}

export function renderSessions(report: ReturnType<typeof reportSessions>): string {
  const ceiling = tokens(report.ceiling), day = (date: string) => date.replace(/T00:00:00\.000Z$/, '').replace('.000Z', 'Z')
  const range = [report.since && 'from ' + day(report.since), report.until && 'before ' + day(report.until)].filter(Boolean)
  let text = range.length ? `Calls ${range.join(', ')} (UTC)\n` : ''
  for (const group of report.groups) {
    const when = report.split === null ? '' : `, started ${group.started === 'before' ? 'before' : 'from'} ${day(report.split)}`
    text += `${group.host === 'claude' ? 'Claude Code' : 'Codex'}${when}: ${plural(group.sessions, 'session')}, ${plural(group.agents, 'agent')}, ${plural(group.calls, 'model call')}\n`
    if (!group.calls) continue
    const mix = (entries: typeof group.models) => entries.slice(0, 5).map(entry => `${entry.name} ${percent(entry.input, group.input)}`).join(', ')
    text += `  Input ${tokens(group.input)}, ${percent(group.cachedInput, group.input)} from cache. Output ${tokens(group.output)}. Mean context ${tokens(Math.round(group.input / group.calls))} per call.\n`
    text += `  Over ${ceiling}: ${percent(group.aboveCeiling.calls, group.calls)} of calls. The part above ${ceiling} is ${percent(group.aboveCeiling.input, group.input)} of input.\n`
    text += `  Agents: ${percent(group.input - group.sessionInput, group.input)} of input. Sessions over ${LONG_SESSION} calls: ${group.longSessions.sessions}, with ${percent(group.longSessions.input, group.sessionInput)} of session input.\n`
    if (group.medianFirstCall !== null) text += `  First call of a new session: median ${tokens(group.medianFirstCall)}.\n`
    if (group.tools) text += `  Responses that wait or check CI: ${percent(group.tools.waitingInput, group.input)} of input. Exactly one tool call: ${percent(group.tools.singleTool, group.tools.responses)} of responses.\n`
    text += `  Models: ${mix(group.models)}. Effort: ${mix(group.efforts)}.\n`
    if (group.advisor.calls) text += `  Advisor: ${plural(group.advisor.calls, 'more call')} with ${tokens(group.advisor.input)} input, not included above.\n`
    if (group.largest.length) text += '  Largest sessions:\n'
    for (const session of group.largest) {
      text += `    started ${session.started?.slice(0, 10) ?? 'unknown'}  ${plural(session.calls, 'call')}  mean ${tokens(Math.round(session.input / session.calls))}  peak ${tokens(session.peakContext)}  ${percent(session.input, group.input)} of input${session.log ? '  ' + escapeTerminalText(session.log) : ''}\n`
    }
  }
  const { unreadableLogs, unreadableLines, unknownUsage } = report.problems
  if (unreadableLogs || unreadableLines || unknownUsage) {
    text += `Not counted: ${plural(unreadableLogs, 'unreadable log')}, ${plural(unreadableLines, 'unreadable line')}, ${plural(unknownUsage, 'call')} without usable counters.\n`
  }
  return text + 'Input counts every token processed, including cache reads. It is not a bill or an allowance.\n'
}

function time(value: string | undefined) {
  if (value === undefined) return undefined
  if (!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\dZ)?$/.test(value) || Number.isNaN(Date.parse(value))) throw new Error(usage)
  return Date.parse(value)
}

export function runUsageSessionsCli(args: string[]): string {
  const string = { type: 'string' } as const
  let values
  try {
    ({ values } = parseArgs({ args, options: { claude: string, codex: string, since: string, until: string, split: string,
      ceiling: string, format: string, names: { type: 'boolean' }, help: { type: 'boolean' } } }))
  } catch { throw new Error(usage) }
  if (values.help) return usage + '\n'
  const folders = [values.claude, values.codex].filter(folder => folder !== undefined)
  const ceiling = values.ceiling === undefined ? undefined : Number(values.ceiling)
  if (!folders.length || !folders.every(isAbsolute) || !['text', 'json', undefined].includes(values.format)
    || (ceiling !== undefined && (!Number.isSafeInteger(ceiling) || ceiling < 1))) throw new Error(usage)
  const report = reportSessions({ ...values, since: time(values.since), until: time(values.until), split: time(values.split), ceiling })
  return values.format === 'json' ? JSON.stringify(report) + '\n' : renderSessions(report)
}
