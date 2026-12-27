#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { evaluate, rules } from './stress-rules.mjs'

const warning = 'Fictional text only. Never paste patient information, real cases, private code or credentials. Do not use for patient care.'
const notice = 'FLAG means the rule triggered. PASS means the rule ran without triggering. NOT_APPLICABLE means the rule was skipped. No result establishes clinical accuracy, safety or readiness for release.'
const ids = rules.map(rule => rule.id)
const usage = [
  'Clinical AI Stress Kit | Fictional wording checks',
  '  node stress-check.mjs --demo [--json]',
  '  node stress-check.mjs --json',
  '  node stress-check.mjs --file sample-output.txt [--rules id,id] [--json]',
  '  node stress-check.mjs --help',
  '',
  'Use a local UTF-8 text file. Omit --rules to run all four checks.',
  ...ids.map(id => '    ' + id),
  'File exit codes: 0 no flags, 1 flagged, 2 invalid input or options.',
  'The demo contains deliberately flawed examples. A completed demo exits 0.'
].join('\n')

function options() {
  const { values, tokens } = parseArgs({
    options: {
      demo: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean' },
      file: { type: 'string' }, rules: { type: 'string' }
    },
    tokens: true
  })
  if (tokens.length !== Object.keys(values).length ||
      (values.help && (values.file !== undefined || values.rules !== undefined || values.demo)) ||
      (values.demo && values.file !== undefined) ||
      (values.rules !== undefined && values.file === undefined) ||
      !tokens.length) {
    throw new Error('Invalid options.')
  }
  return values
}

// Export only a fixed set of labels and status values, never source text or filenames.
function grade(text, selected) {
  return evaluate(text, selected).map(({ id, label, status }) => ({ id, label, status }))
}

function run({ file, rules: selected }) {
  if (file === undefined) {
    const cases = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
    if (cases.length !== 8) throw new Error('Invalid demo.')
    const results = cases.map(example => ({
      id: example.id,
      checks: grade(example.naiveAiOutput, example.applicableRules)
    }))
    return { mode: 'demo', description: 'Fictional examples | Deliberately flawed drafts', results }
  }

  if (!statSync(file).isFile()) throw new Error('Expected a text file.')
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file))
  const checks = grade(text, selected === undefined ? ids : selected.split(',').map(id => id.trim()))
  return { mode: 'file', results: [{ id: 'draft', checks }] }
}

function table({ mode, description, results }) {
  const title = description ?? 'Fictional draft'
  const rows = [['Example', 'Rule', 'Status']]
  for (const result of results) {
    for (const { id, status } of result.checks) {
      if (mode === 'demo' && status === 'NOT_APPLICABLE') continue
      rows.push([result.id, id, status])
    }
  }
  const columns = rows.map(([name, rule, status]) => name.padEnd(10) + rule.padEnd(27) + status)
  return [title, columns[0], '-'.repeat(51), ...columns.slice(1)].join('\n')
}

function print(value, json, error = false) {
  const output = json
    ? JSON.stringify({ ...value, warning, notice }, null, 2)
    : [warning, value.help ?? value.error ?? table(value), notice].join('\n\n')
  const stream = error ? process.stderr : process.stdout
  stream.write(output + '\n')
}

try {
  const args = options()
  const report = args.help ? { help: usage } : run(args)
  print(report, args.json)
  if (report.mode === 'file' && report.results[0].checks.some(row => row.status === 'FLAG')) {
    process.exitCode = 1
  }
} catch {
  // File and argument errors can include sensitive input. Never echo the original error.
  print({ error: 'Invalid run. Check the options, rule names and non-empty UTF-8 text. See --help.' },
    process.argv.slice(2).includes('--json'), true)
  process.exitCode = 2
}
