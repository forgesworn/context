// Offline overhead check for the easy case: one known identifier and short blocks.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { encode } from 'gpt-tokenizer/encoding/o200k_base'
import { createRepositoryNavigationServer } from '../packages/context-tools/dist/repository-navigation-mcp.js'

const fixtures = {
  'score.ts': ['tsScore', `export function tsScore(items: number) {
  return Math.max(0, items);
}

export function display(items: number) {
  return String(tsScore(items));
}

function checkEmpty() {
  if (tsScore(-1) !== 0) throw Error("negative");
}`],
  'score.rs': ['rust_score', `pub fn rust_score(items: i32) -> i32 {
    items.max(0)
}

pub fn display(items: i32) -> String {
    rust_score(items).to_string()
}

fn check_empty() {
    assert_eq!(rust_score(-1), 0);
}`],
  'Score.kt': ['kotlinScore', `fun kotlinScore(items: Int): Int {
    return items.coerceAtLeast(0)
}

fun display(items: Int): String {
    return kotlinScore(items).toString()
}

fun checkEmpty() {
    check(kotlinScore(-1) == 0)
}`],
}

const root = await realpath(await mkdtemp(join(tmpdir(), 'context-retrieval-')))
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-C', root, ...args], {
  env, encoding: 'utf8', timeout: 15000,
})

async function context(term) {
  const { server } = createRepositoryNavigationServer(root)
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'targeted-retrieval', version: '1' })
  async function call(name, args) {
    const answer = await client.callTool({ name, arguments: { expectedRoot: root, ...args } })
    assert.ok(!answer.isError, answer.content[0].text)
    return answer.content[0].text
  }
  try {
    await server.connect(serverSide)
    await client.connect(clientSide)
    const search = await call('repository_search', { term, format: 'json', maxResults: 8 })
    const { results, generation } = JSON.parse(search)
    assert.equal(results.length, 3)
    const sources = results.map(({ path, line }) => ({ path, line }))
    const packet = await call('repository_packet', {
      mode: 'plan', expectedGeneration: generation, spec: { sources }, format: 'text',
    })
    return { evidence: packet, replies: [search, packet] }
  } finally {
    await client.close()
    await server.close()
  }
}

function plain(term) {
  const evidence = git('grep', '--no-color', '-n', '-w', '-C', '2', '-e', term, '--')
  return { evidence, replies: [evidence] }
}

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  return { min: sorted[0], median: sorted[1], max: sorted[2] }
}

try {
  git('init', '-q')
  for (const [path, [, source]] of Object.entries(fixtures)) await writeFile(join(root, path), source + '\n')
  git('add', '.')
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false',
    'commit', '-qm', 'Targeted retrieval fixtures')
  const results = []
  for (const [path, [term, source]] of Object.entries(fixtures)) {
    const arms = { plain: [], context: [] }
    for (let run = 0; run < 3; run++) {
      for (const operation of (run + results.length) % 2 ? [context, plain] : [plain, context]) {
        const start = performance.now()
        const { evidence, replies } = await operation(term)
        const elapsedMs = Math.round(performance.now() - start)
        assert.ok(evidence.includes(path))
        // Check the actual packet, not just the search hits. Include the invariant and test.
        for (const line of source.split('\n').filter(Boolean)) assert.ok(evidence.includes(line.trim()), line)
        const replyTokens = replies.reduce((sum, reply) => sum + encode(reply).length, 0)
        arms[operation.name].push({ elapsedMs, replyTokens })
      }
    }
    const result = { path, term }
    for (const [name, samples] of Object.entries(arms)) {
      result[name] = { replyTokens: stats(samples.map(s => s.replyTokens)), elapsedMs: stats(samples.map(s => s.elapsedMs)) }
    }
    results.push(result)
  }
  console.log(JSON.stringify({
    scope: 'Synthetic short blocks, git grep -C2 vs fresh in-process MCP search + plan. Three repetitions.',
    measure: 'o200k_base reply text only. No model, review, billing or whole-task inference measurement.',
    results,
  }, null, 2))
} finally {
  await rm(root, { recursive: true, force: true })
}
