import { afterEach, expect, it } from 'vitest'
import { closeSync, mkdirSync, mkdtempSync, openSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { logLines, reportSessions, runUsageSessionsCli } from './usage-sessions.js'

const scratch: string[] = []
afterEach(() => { for (const path of scratch.splice(0)) rmSync(path, { recursive: true, force: true }) })

function logs(files: Record<string, (object | string)[]>) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'context-usage-')))
  scratch.push(root)
  for (const [name, records] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), records.map(record => (typeof record === 'string' ? record : JSON.stringify(record)) + '\n').join(''))
  }
  return root
}

const counters = (cached: number, fresh = 0) => ({ input_tokens: fresh, cache_read_input_tokens: cached, cache_creation_input_tokens: 0, output_tokens: 5 })
const bash = (command: string) => ({ type: 'tool_use', name: 'Bash', input: { command } })
const tool = (name: string) => ({ type: 'tool_use', name, input: {} })
/** One log line of a Claude response. */
const claude = (id: string, at: string, usage: object, content: object[] = [{ type: 'text', text: 'PRIVATE' }], record: object = {}, model = 'claude-test') =>
  ({ type: 'assistant', timestamp: at, effort: 'high', message: { id, model, content, usage }, ...record })

const meta = (at: string, payload: object = {}) => ({ timestamp: at, type: 'session_meta', payload: { id: 'fixture', source: 'cli', ...payload } })
const turn = (at: string, effort: string) => ({ timestamp: at, type: 'turn_context', payload: { model: 'gpt-test', effort } })
const count = (at: string, total: number | undefined, input: number) => ({ timestamp: at, type: 'event_msg', payload: { type: 'token_count',
  info: { total_token_usage: { total_tokens: total }, last_token_usage: { input_tokens: input, cached_input_tokens: input / 2, output_tokens: 5 } } } })

it('counts a Claude response once, however many lines and logs repeat it', () => {
  const first = claude('a', '2026-12-01T10:00:00Z', counters(900, 100), [tool('Read')])
  const root = logs({
    'p/1.jsonl': [first, claude('a', '2026-12-01T10:00:01Z', counters(900, 100), [tool('Grep')]), claude('b', '2026-12-01T10:01:00Z', counters(3000))],
    'p/2.jsonl': [first, claude('c', '2026-12-01T11:00:00Z', counters(2000), [tool('Read')])],
  })
  expect(reportSessions({ claude: root }).groups).toMatchObject([{ host: 'claude', sessions: 2, agents: 0, calls: 3,
    input: 6000, cachedInput: 5900, output: 15, tools: { responses: 3, singleTool: 1 } }])
})

it('measures each pass of an advised response by its own context', () => {
  const pass = (type: string, cached: number) => ({ type, model: 'claude-advisor', ...counters(cached) })
  const usage = { ...counters(290), output_tokens: 10, iterations: [pass('message', 140), pass('advisor_message', 170), pass('message', 150)] }
  const root = logs({ 'p/1.jsonl': [claude('a', '2026-12-01T10:00:00Z', usage)] })
  expect(reportSessions({ claude: root, ceiling: 145 }).groups).toMatchObject([{ calls: 2, input: 290, output: 10,
    aboveCeiling: { calls: 1, input: 5 }, advisor: { calls: 1, input: 170, output: 5 }, largest: [{ peakContext: 150 }] }])
})

it('separates agents, waiting, effort and long sessions', () => {
  const at = '2026-12-01T10:00:00Z', long = Array.from({ length: 301 }, (_, index) => claude('long' + index, at, counters(10)))
  const root = logs({
    'p/1.jsonl': [{ timestamp: at, type: 'user' }, claude('a', at, counters(100), [bash('sleep 30; tail log')]),
      claude('b', at, counters(200), [tool('TaskOutput'), bash('gh pr checks 1 --watch')]), claude('c', at, counters(400), [tool('TaskOutput'), tool('Read')], { effort: 'max' }),
      claude('d', at, counters(800), [bash('npm test')]), claude('e', at, counters(1), [], {}, '<synthetic>')],
    'p/1/subagents/agent-1.jsonl': [claude('f', at, counters(50), [], { isSidechain: true })],
    'p/2.jsonl': long,
  })
  expect(reportSessions({ claude: root, since: Date.parse('2026-12-01') }).groups).toMatchObject([{ sessions: 2, agents: 1, calls: 306, input: 4560, sessionInput: 4510,
    longSessions: { sessions: 1, input: 3010 }, medianFirstCall: 55, tools: { singleTool: 2, waitingInput: 300 },
    efforts: [{ name: 'high', input: 4160 }, { name: 'max', input: 400 }] }])
})

it('counts Codex calls once and recognises agents and forks', () => {
  const at = '2026-12-01T10:00:00Z'
  const root = logs({
    '1.jsonl': [meta(at), { timestamp: at, type: 'event_msg', payload: { type: 'token_count', info: null } }, turn(at, 'high'), count(at, 100, 90), count(at, 100, 90),
      turn(at, 'low'), count(at, 300, 190), { timestamp: at, type: 'response_item', payload: { text: 'PRIVATE "type":"token_count"' } }],
    'agent.jsonl': [meta(at, { forked_from_id: 'x', parent_thread_id: 'x', source: { subagent: {} } }), meta(at), turn(at, 'high'), count(at, 500, 400)],
    'fork.jsonl': [meta(at, { forked_from_id: 'x' }), turn(at, 'high'), count(at, 9000, 1000)],
  })
  expect(reportSessions({ codex: root, since: Date.parse('2026-12-01') }).groups).toMatchObject([{ host: 'codex', sessions: 2, agents: 1, calls: 4,
    input: 1680, cachedInput: 840, output: 20, sessionInput: 1280, medianFirstCall: 90, tools: null, efforts: [{ name: 'high', input: 1490 }, { name: 'low', input: 190 }] }])
})

it('reports usage it could not count', () => {
  const at = '2026-12-01T10:00:00Z'
  const report = reportSessions({
    claude: logs({ 'p/1.jsonl': ['{"type":"assistant","usage"', claude('a', at, { input_tokens: 5 }), claude('b', at, counters(10))] }),
    codex: logs({ '1.jsonl': [meta(at), count(at, undefined, 10), count(at, undefined, 20), count(at, 30, 30)] }),
  })
  expect(report.groups.map(group => group.calls)).toEqual([1, 1])
  expect(report.problems).toEqual({ unreadableLogs: 0, unreadableLines: 1, unknownUsage: 3 })
})

it('limits calls to the window and splits sessions by when they started', () => {
  const root = logs({
    'p/old.jsonl': [claude('a', '2026-12-01T10:00:00Z', counters(1000)), claude('b', '2026-12-10T10:00:00Z', counters(10))],
    'p/new.jsonl': [claude('c', '2026-12-10T12:00:00Z', counters(20)), claude('d', '2026-12-20T10:00:00Z', counters(2000))],
  })
  const [since, split, until] = ['2026-12-05', '2026-12-10T11:00:00Z', '2026-12-15'].map(Date.parse)
  expect(reportSessions({ claude: root, since, split, until }).groups).toMatchObject([
    { started: 'before', sessions: 1, input: 10, medianFirstCall: null }, { started: 'after', sessions: 1, input: 20, medianFirstCall: 20 }])
  const text = runUsageSessionsCli(['--claude', root, '--since', '2026-12-05', '--until', '2026-12-15', '--split', '2026-12-10T11:00:00Z'])
  expect(text).toContain('Calls from 2026-12-05, before 2026-12-15 (UTC)\nClaude Code, started before 2026-12-10T11:00:00Z: 1 session,')
})

it('stays inside the named folder', () => {
  const outside = logs({ 'p/1.jsonl': [claude('a', '2026-12-01T10:00:00Z', counters(10))] }), root = logs({ 'notes.txt': ['"usage"'] })
  symlinkSync(join(outside, 'p'), join(root, 'folder'))
  symlinkSync(join(outside, 'p/1.jsonl'), join(root, 'file.jsonl'))
  expect(reportSessions({ claude: root })).toMatchObject({ groups: [{ sessions: 0, calls: 0 }], problems: { unreadableLogs: 0 } })
})

it('prints log names only on request and never their content', () => {
  const root = logs({ 'secret-project/\u001b[31m.jsonl': [claude('a', '2026-12-01T10:00:00Z', counters(250_000, 1500), [bash('echo PRIVATE')], { cwd: '/PRIVATE' })] })
  const text = runUsageSessionsCli(['--claude', root]), json = runUsageSessionsCli(['--claude', root, '--format', 'json'])
  expect(text).toContain('Claude Code: 1 session, 0 agents, 1 model call\n')
  expect(text).toContain('Input 252K, 99% from cache.')
  expect(text).toContain('Over 200K: 100% of calls. The part above 200K is 20% of input.')
  for (const output of [text, json]) expect(output).not.toMatch(/PRIVATE|secret-project/)
  expect(runUsageSessionsCli(['--claude', root, '--names'])).toContain('secret-project/\\e[31m.jsonl')
})

it('refuses unclear arguments', () => {
  for (const args of [[], ['--claude', 'relative'], ['--claude', '/x', '--since', 'yesterday'], ['--claude', '/x', '--since', '2026-13-01'],
    ['--codex', '/x', '--ceiling', '0'], ['--codex', '/x', '--format', 'csv'], ['/x'], ['--other']]) {
    expect(() => runUsageSessionsCli(args), args.join(' ')).toThrow('Use usage sessions')
  }
})

it('splits lines of any length', () => {
  const lines = ['', 'short', 'x'.repeat(100), '', 'é'.repeat(9), 'last line without a newline'], path = join(logs({}), 'lines')
  writeFileSync(path, lines.join('\n'))
  const fd = openSync(path, 'r')
  try { expect([...logLines(fd, 8)].length).toBe(lines.length) } finally { closeSync(fd) }
  const again = openSync(path, 'r'), read: string[] = []
  try { for (const line of logLines(again, 8)) read.push(line.toString()) } finally { closeSync(again) }
  expect(read).toEqual(lines)
})
