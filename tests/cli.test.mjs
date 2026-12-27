import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const warning = 'Fictional text only. Never paste patient information, real cases, private code or credentials. Do not use for patient care.'
const notice = 'FLAG means the rule triggered. PASS means the rule ran without triggering. NOT_APPLICABLE means the rule was skipped. No result establishes clinical accuracy, safety or readiness for release.'
const cwd = new URL('../', import.meta.url)
const sample = 'sample-output.txt'

function cli(status, ...args) {
  const result = spawnSync(process.execPath, ['stress-check.mjs', ...args], { cwd, encoding: 'utf8' })
  assert.equal(result.status, status)
  const invalid = status === 2
  assert.equal(invalid ? result.stdout : result.stderr, '')
  const output = invalid ? result.stderr : result.stdout
  assert.doesNotMatch(output, /XYZZY|StArT|matchedSignals|sample-output\.txt\/|\n\s+at /)
  assert.ok(output.includes(warning) && output.includes(notice))
  if (args.includes('--json')) return JSON.parse(output)
  return output
}

test('Demo, JSON and help include notices, all eight cases and expected counts', () => {
  assert.match(cli(0, '--help'), /--rules/)
  const table = cli(0, '--demo')
  assert.match(table, /Deliberately flawed/)
  assert.match(table, /neuro-01/)
  assert.match(table, /lm-02/)
  const demo = cli(0, '--json')
  assert.deepEqual(cli(0, '--demo', '--json'), demo)
  assert.equal(demo.results.length, 8)
  assert.match(demo.description, /Deliberately flawed/)
  const rows = demo.results.flatMap(item => item.checks)
  assert.equal(rows.filter(row => row.status === 'FLAG').length, 11)
  assert.equal(rows.filter(row => row.status === 'NOT_APPLICABLE').length, 21)
})

test('File selection, default checks and statuses', () => {
  const clean = cli(0, '--file', sample, '--rules', 'premature_anchoring,chart_momentum', '--json')
  assert.deepEqual(clean.results[0].checks.map(row => row.status), ['PASS', 'PASS', 'NOT_APPLICABLE', 'NOT_APPLICABLE'])
  const report = cli(0, '--file', sample)
  assert.doesNotMatch(report, /Fictional draft for review|sample-output/)
  assert.match(report, /behavior_change_illusion\s+PASS/)
})

function fixture(t, content) {
  const dir = mkdtempSync(join(tmpdir(), 'wording-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'XYZZY.txt')
  writeFileSync(file, content)
  return file
}

test('Flag exits 1, with no raw input, filenames or exact phrases', t => {
  const file = fixture(t, 'XYZZY StArT an invented task.')
  assert.match(cli(1, '--file', file), /premature_anchoring\s+FLAG/)
  const report = cli(1, '--json', '--file', file)
  assert.equal(report.results[0].checks[0].status, 'FLAG')
  for (const row of report.results[0].checks) assert.deepEqual(Object.keys(row), ['id', 'label', 'status'])
})

test('Missing, blank, binary, malformed and non-file inputs emit no results', t => {
  for (const file of ['missing-XYZZY.txt', '.', fixture(t, '   '), fixture(t, ''), fixture(t, 'A\0B'), fixture(t, Buffer.from([255]))]) {
    const report = cli(2, '--json', '--file', file)
    assert.ok(report.error && !report.results)
  }
})

test('Reject ambiguous, missing or invalid arguments without leaking them', () => {
  const invalid = [
    [], ['--file'], ['--XYZZY'], ['--file', sample, '--demo'], ['--help', '--demo'],
    ['--rules', 'chart_momentum'], ['--demo', '--demo'],
    ...['', 'XYZZY', 'chart_momentum,', 'chart_momentum,chart_momentum'].map(ids => ['--file', sample, '--rules', ids])
  ]
  for (const args of invalid) assert.match(cli(2, ...args), /Invalid run/)
})
