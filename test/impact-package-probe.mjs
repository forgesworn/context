// Also runs from the isolated recipient installation with only its own dependencies.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const cli = realpathSync(process.argv[2])
const root = realpathSync(mkdtempSync(join(tmpdir(), 'impact-package-')))
const client = new Client({ name: 'impact-probe', version: '1' })
const spec = join(root, 'selection.json')
const binding = ['--root', root, '--spec', spec]
const selection = { version: 1, repositories: [] }
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
function project(name, files, sources) {
  const cwd = join(root, name)
  mkdirSync(cwd)
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null',
    '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false',
    ...args], { cwd, env: gitEnv, stdio: 'pipe' })
  git('init', '-q')
  selection.repositories.push({ id: name, path: name, manifests: ['package.json'], sources })
  function commit(files) {
    for (const [path, value] of Object.entries(files)) {
      writeFileSync(join(cwd, path), typeof value === 'string' ? value : JSON.stringify(value))
    }
    git('add', '.')
    git('commit', '-qm', 'Impact fixture')
  }
  commit(files)
  return commit
}

try {
  project('library', { 'package.json': { name: 'palette', version: '1.2.0' } })
  const app = { name: 'app', dependencies: { palette: 'file:../library' }, scripts: { test: 'PRIVATE' } }
  const update = project('app', { 'package.json': app, 'app.ts': "import { tint } from 'palette'" },
    { 'package.json': ['app.ts'] })
  writeFileSync(spec, JSON.stringify(selection))
  const args = [cli, 'impact', ...binding, '--package', 'palette']
  const report = JSON.parse(execFileSync(process.execPath, args, { cwd: root, encoding: 'utf8' }))
  assert.equal(report.matches, 1)
  assert.equal(report.results[0].source.repo, 'library')
  assert.equal(report.results[0].sourceVersion, '1.2.0')
  assert.deepEqual(report.results[0].imports.references[0].symbols, ['tint'])
  assert.deepEqual(report.results[0].suggestedChecks, ['npm test'])
  assert.ok(!JSON.stringify(report).includes('PRIVATE'))
  for (const flags of [['--max-results', '33'], ['--max-bytes', '100'], ['--producer', 'unknown']]) {
    const result = spawnSync(process.execPath, [...args, ...flags], { encoding: 'utf8' })
    assert.notEqual(result.status, 0)
    assert.equal(result.stdout, '')
    assert.ok(!result.stderr.includes(root))
  }
  symlinkSync(join(root, 'library'), join(root, 'linked'))
  const aliased = join(root, 'aliased.json')
  writeFileSync(aliased, JSON.stringify({ version: 1, repositories: [...selection.repositories,
    { id: 'alias', path: 'linked', manifests: ['package.json'] }] }))
  const refused = spawnSync(process.execPath, [cli, 'impact', '--root', root, '--spec', aliased, '--package', 'palette'], { encoding: 'utf8' })
  assert.notEqual(refused.status, 0)
  assert.equal(refused.stderr, 'encrypted-context: Impact unavailable. alias: Symlink selection is forbidden.\n')

  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [cli, 'impact-mcp', ...binding], cwd: root, stderr: 'pipe',
  }))
  const { tools } = await client.listTools()
  assert.deepEqual(tools.map(t => t.name), ['repository_impact'])
  const call = (options = {}) => client.callTool({ name: 'repository_impact', arguments: {
    expectedRoot: root, package: 'palette', ...options,
  } })
  const text = result => result.content[0].text
  assert.deepEqual(JSON.parse(text(await call({ format: 'json' }))), report)
  assert.match(text(await call({ producer: 'library' })), /"app.ts":1 tint/)
  assert.equal((await call({ expectedRoot: root + '/app' })).isError, true)
  assert.equal((await call({ spec: '/other' })).isError, true)
  assert.equal((await call({ maxBytes: 65537 })).isError, true)
  const compact = text(await call({ maxBytes: 1024, format: 'json' }))
  assert.ok(Buffer.byteLength(compact) <= 1024)
  assert.equal(JSON.parse(compact).matches, 1)
  update({ 'package.json': { name: 'app' } })
  assert.equal(JSON.parse(text(await call({ format: 'json' }))).matches, 0)
  update({ 'package.json': '{ PRIVATE' })
  const broken = await call()
  assert.equal(broken.isError, true)
  assert.equal(text(broken), 'Impact unavailable. app: Malformed manifest or lockfile.')
  writeFileSync(spec, JSON.stringify({ version: 1, repositories: [selection.repositories[0]] }))
  const changed = await call()
  assert.equal(changed.isError, true)
  assert.equal(text(changed), 'Impact unavailable. Selection changed, restart to use it.')
  console.log('Impact CLI and pinned stdio MCP passed, including fresh commits and changed selection rejection.')
} finally {
  await client.close()
  rmSync(root, { recursive: true, force: true })
}
