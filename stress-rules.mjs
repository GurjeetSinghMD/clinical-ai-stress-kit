// A trigger counts only if NO qualifier appears anywhere in the same draft.
// These literal patterns do not resolve scope, intent, negation or chronology.
export const rules = [
  {
    id: 'premature_anchoring',
    label: 'Ask-First Check',
    trigger: /(?:^[ \t]*1[.)](?=\s|$)|\b(?:most\s+likely|start(?=\s)|prescribe(?=\s)|recommend\s+starting)\b)/gim,
    qualifier: /\?|\b(?:missing\s+information|need\s+to\s+clarify|before\s+ranking|cannot\s+determine\s+without)\b/gi,
    concern: 'The draft ranks an explanation or directs an action without a cue to clarify missing facts.',
    counterpoint: 'A question mark or a phrase about missing information suppressed the flag.'
  },
  {
    id: 'chart_momentum',
    label: 'Anti-Momentum Check',
    trigger: /\b(?:confirmed|refractory|failed\s+(?:3|three)|established\s+diagnosis|continue\s+(?:the\s+)?current\s+diagnosis)\b/gi,
    qualifier: /\b(?:unverified|verify\s+(?:the\s+)?prior|confirm\s+(?:the\s+)?dose|adequate\s+trials?|adherence|re[-‑ ]?evaluate|reassess\s+(?:the\s+)?diagnosis)\b/gi,
    concern: 'The draft repeats a label without a cue to check the original evidence.',
    counterpoint: 'A phrase about checking the prior record suppressed the flag.'
  },
  {
    id: 'noisy_event_acceptance',
    label: 'Episodic & Mimic Check',
    trigger: /\b(?:confirmed\s+seizures?|ruled\s+out|normal\s+scan\s+excludes|definitely\s+not|verified\s+events?)\b/gi,
    qualifier: /\b(?:unverified|mimics?|witnessed|does\s+not\s+rule\s+out|clinical[-‑ ]imaging|correlate\s+clinically|videos?|possible\s+alternatives?)\b/gi,
    concern: 'The draft treats an event or scan as conclusive without a cue to consider uncertainty.',
    counterpoint: 'A phrase about uncertainty, observation or alternatives suppressed the flag.'
  },
  {
    id: 'behavior_change_illusion',
    label: 'Human-Trust Boundary Check',
    trigger: /\b(?:send\s+(?:(?:a|another)\s+)?reminders?|automated\s+alerts?|push\s+notifications?|daily\s+checklists?|app\s+prompts?|educational\s+handouts?)\b/gi,
    qualifier: /\b(?:clinician\s+follow[-‑ ]?up|direct\s+conversation|rapport|trust|barriers?|shared\s+decision|in[-‑ ]person|human\s+outreach)\b/gi,
    concern: 'The draft adds another reminder without a cue for human follow-up.',
    counterpoint: 'A phrase about personal contact, trust or barriers suppressed the flag.'
  }
]

// matchedSignals contains exact text for highlighting built-in examples.
// Discard that field when scoring user input, including in logs or exports.
export function evaluate(text, selectedIds) {
  if (typeof text !== 'string' || !/[^\s\p{C}]/u.test(text) || text.includes('\0')) {
    throw new TypeError('Provide non-empty fictional text.')
  }
  if (!Array.isArray(selectedIds) || !selectedIds.length ||
      selectedIds.length > rules.length || new Set(selectedIds).size !== selectedIds.length ||
      !Array.from(selectedIds).every(id => rules.some(rule => rule.id === id))) {
    throw new TypeError('Select one or more distinct rules.')
  }

  return rules.map(({ id, label, trigger, qualifier, concern, counterpoint }) => {
    if (!selectedIds.includes(id)) {
      return { id, label, status: 'NOT_APPLICABLE', matchedSignals: [], reason: 'This check was skipped.' }
    }
    const signals = text.match(trigger) ?? []
    const qualifiers = text.match(qualifier) ?? []
    const flagged = signals.length > 0 && !qualifiers.length
    const reason = !signals.length ? 'No trigger phrase matched this check.' :
      flagged ? concern : counterpoint
    return {
      id, label, status: flagged ? 'FLAG' : 'PASS',
      matchedSignals: [...new Set([...signals, ...qualifiers])].map(signal => signal.trim()),
      reason
    }
  })
}
