// Compare the installed command's JSON with independently prepared expectations.
// With no arguments, create disposable Git projects. External runs are explicitly selected.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import assert from 'node:assert/strict'

const cli = fileURLToPath(new URL('../packages/context-tools/bin/encrypted-context.mjs', import.meta.url))
const { values } = parseArgs({ options: { root: { type: 'string' }, spec: { type: 'string' }, expect: { type: 'string' } } })
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
const key = ({ repo, manifest }) => repo + '/' + manifest

function fixture(root) {
  const repositories = []
  function project(id, manifest, files = {}) {
    const cwd = join(root, id)
    mkdirSync(cwd)
    const sources = Object.keys(files).filter(name => name.endsWith('.ts'))
    repositories.push({ id, path: id, manifests: ['package.json'],
      ...(sources.length ? { sources: { 'package.json': sources } } : {}) })
    writeFileSync(join(cwd, 'package.json'), JSON.stringify(manifest))
    for (const [name, content] of Object.entries(files)) writeFileSync(join(cwd, name), content)
    const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
      '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd, env, stdio: 'pipe' })
    git('init', '-q')
    git('add', '.')
    git('commit', '-qm', 'Selected project')
  }
  project('paint', { name: 'palette', version: '2.0.0' })
  project('renderer', { name: 'view', version: '1.0.0', dependencies: { palette: 'file:../paint' },
    scripts: { test: 'exit 1' } }, { 'view.ts': "import { tint } from 'palette'" })
  project('app', { name: 'app', devDependencies: { view: 'file:../renderer' } })
  const legacy = { name: 'legacy', dependencies: { palette: '^1.0.0' } }
  project('legacy', legacy, { 'package-lock.json': JSON.stringify({ lockfileVersion: 3, packages: {
    '': legacy, 'node_modules/palette': { version: '1.3.0', resolved: 'https://registry.invalid/pkg.tgz', integrity: 'sha512-demo' },
  } }) })
  project('unknown', { name: 'unknown', dependencies: { palette: 'file:../unselected' } })
  const spec = join(root, 'selection.json')
  writeFileSync(spec, JSON.stringify({ version: 1, repositories }))
  return { root, spec, expected: { package: 'palette', ecosystem: 'npm', consumers: {
    'renderer/package.json': { depth: 1, scope: 'dependencies', source: 'paint/package.json',
      resolution: 'local-source-reference', sourceVersion: '2.0.0', suggestedChecks: ['npm test'],
      references: [{ path: 'view.ts', line: 1, symbols: ['tint'], moreSymbols: false }] },
    'app/package.json': { depth: 2, scope: 'devDependencies', source: 'renderer/package.json',
      resolution: 'local-source-reference', sourceVersion: '1.0.0', suggestedChecks: [] },
    'legacy/package.json': { depth: 1, scope: 'dependencies', source: null,
      resolution: 'locked-artifact', lockedVersion: '1.3.0', requestedVersion: '^1.0.0' },
    'unknown/package.json': { depth: 1, scope: 'dependencies', source: null,
      resolution: 'unresolved', reason: 'local-target-not-selected' },
  } } }
}

function measure({ root, spec, expected }) {
  const start = performance.now()
  const reply = execFileSync(process.execPath, [cli, 'impact', '--root', root, '--spec', spec,
    '--package', expected.package, '--ecosystem', expected.ecosystem, '--max-results', '32', '--max-bytes', '65536',
    ...(expected.producer ? ['--producer', expected.producer] : [])], { encoding: 'utf8', timeout: 125000, stdio: 'pipe' })
  const elapsedMs = Math.round(performance.now() - start)
  const output = JSON.parse(reply)
  assert.ok(output.complete && !output.installedVerified && output.workingInputsDiffer === 0, 'Incomplete report or dirty selection')
  const found = new Map(output.results.map(row => [key(row.consumer), row]))
  assert.equal(found.size, output.matches)
  const wanted = Object.entries(expected.consumers)
  const missed = wanted.filter(([id]) => !found.has(id)).length
  const unexpected = [...found.keys()].filter(id => !Object.hasOwn(expected.consumers, id)).length
  let incorrectSources = 0, incorrectEvidence = 0
  for (const [id, prediction] of wanted) {
    for (const field of ['source', 'resolution', 'scope', 'depth']) assert.ok(Object.hasOwn(prediction, field))
    const row = found.get(id)
    if (!row) continue
    const { source, ...fields } = prediction
    if (source !== (row.source && key(row.source))) incorrectSources++
    const actual = { ...row, commit: row.consumer.commit, references: row.imports?.references }
    if (!Object.entries(fields).every(([k, v]) => isDeepStrictEqual(actual[k], v))) incorrectEvidence++
  }
  console.log(JSON.stringify({ selectedFixture: !values.root, expectedConsumers: wanted.length, found: found.size,
    missed, unexpected, incorrectSources, incorrectEvidence, elapsedMs, replyBytes: Buffer.byteLength(reply) }))
  assert.equal(missed + unexpected + incorrectSources + incorrectEvidence, 0, 'Consumer impact differed from expectations')
}

if (Object.keys(values).length) {
  assert.ok([values.root, values.spec, values.expect].every(v => v && isAbsolute(v)), 'Supply --root ABS --spec ABS --expect ABS')
  measure({ root: values.root, spec: values.spec, expected: JSON.parse(readFileSync(values.expect, 'utf8')) })
} else {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'context-impact-bench-')))
  try { measure(fixture(root)) } finally { rmSync(root, { recursive: true, force: true }) }
}
