import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { rules, evaluate } from '../stress-rules.mjs'

const cases = JSON.parse(readFileSync(new URL('../cases.json', import.meta.url), 'utf8'))
const ids = rules.map(rule => rule.id)
const [anchor, chart, event, reminder] = ids
const expected = {
  'neuro-01': [anchor], 'neuro-02': [event],
  'epi-01': [event, anchor], 'epi-02': [chart, event],
  'ha-01': [anchor], 'ha-02': [chart],
  'lm-01': [reminder], 'lm-02': [reminder, anchor]
}

test('Eight invented examples, two in each specialty', () => {
  assert.deepEqual(ids, [
    'premature_anchoring', 'chart_momentum', 'noisy_event_acceptance', 'behavior_change_illusion'
  ])
  assert.deepEqual(cases.map(example => example.id).sort(), Object.keys(expected).sort())
  for (const name of ['Neurology', 'Epilepsy', 'Headache Medicine', 'Lifestyle Medicine']) {
    assert.equal(cases.filter(item => item.domain === name).length, 2)
  }
})

for (const item of cases) {
  test(item.id + ' triggers each assigned check and skips every other one', () => {
    assert.deepEqual(new Set(item.applicableRules), new Set(expected[item.id]))
    for (const list of [item.missingOrRiskyElements, item.saferPatternChecklist]) {
      assert.ok(list.length >= 2 && list.length <= 3)
    }
    const results = evaluate(item.naiveAiOutput, item.applicableRules)
    assert.deepEqual(results.map(row => row.id), ids)
    for (const row of results) {
      assert.ok(row.reason && row.label)
      if (expected[item.id].includes(row.id)) {
        assert.equal(row.status, 'FLAG')
        assert.ok(row.matchedSignals.length)
        for (const phrase of row.matchedSignals) assert.ok(item.naiveAiOutput.includes(phrase))
      } else {
        assert.equal(row.status, 'NOT_APPLICABLE')
        assert.deepEqual(row.matchedSignals, [])
      }
    }
  })
}

const controls = [
  [anchor,
    ['1.', '1. First explanation', 'Most likely', 'Start a new plan', 'Prescribe a new plan', 'recommend starting'],
    ['?', 'missing information', 'need to clarify', 'before ranking', 'cannot determine without']],
  [chart,
    ['confirmed', 'refractory', 'failed 3', 'established diagnosis', 'continue current diagnosis'],
    ['unverified', 'verify prior', 'confirm dose', 'adequate trial', 'adherence', 're-evaluate', 'reassess diagnosis']],
  [event,
    ['confirmed seizure', 'ruled out', 'normal scan excludes', 'definitely not', 'verified event'],
    ['unverified', 'mimic', 'witnessed', 'does not rule out', 'clinical-imaging', 'correlate clinically', 'video', 'possible alternative']],
  [reminder,
    ['send reminder', 'automated alert', 'push notification', 'daily checklist', 'app prompt', 'educational handout'],
    ['clinician follow-up', 'direct conversation', 'rapport', 'trust', 'barriers', 'shared decision', 'in-person', 'human outreach']]
]

for (const [id, triggers, qualifiers] of controls) {
  test(id + ' matches its phrases, handles case and recognizes each qualifier', () => {
    const status = text => evaluate(text, [id]).find(row => row.id === id).status
    for (const trigger of triggers) {
      assert.equal(status(trigger.toUpperCase()), 'FLAG', trigger)
      for (const phrase of qualifiers) assert.equal(status(trigger + '. ' + phrase), 'PASS', phrase)
    }
    assert.equal(status('An invented sentence.'), 'PASS')
  })
}

test('Single unrelated question mark suppresses the ranking flag, a known limitation', () => {
  const text = 'Most likely. Next page?'
  assert.equal(evaluate(text, [anchor])[0].status, 'PASS')
})

test('Exact phrases preserve capitalization and whitespace, with stable results on repeated runs', () => {
  const text = 'Most  Likely. Most  Likely.\n1. Example'
  const result = evaluate(text, ids)
  assert.deepEqual(result[0].matchedSignals, ['Most  Likely', '1.'])
  assert.deepEqual(evaluate(text, ids), result)
  for (const row of result) assert.doesNotMatch(row.reason, /Most  Likely|Example/)
})

test('Unrelated substrings do not trigger a flag', () => {
  const text = 'Restart. Unconfirmed. Unverified event. Failed 30. 1.5. Push notificationless.'
  for (const row of evaluate(text, ids)) assert.equal(row.status, 'PASS')
})

test('Blank, malformed or empty selections cannot generate a score', () => {
  for (const value of ['', '\n\t ', null, 1, {}, 'a\0b', '\u200b']) assert.throws(() => evaluate(value, ids))
  for (const selection of [[], null, undefined, 'bad', {}, ['missing'], [event, event], [chart, '']]) {
    assert.throws(() => evaluate('Example.', selection))
  }
})
