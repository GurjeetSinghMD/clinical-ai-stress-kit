const byId = id => document.getElementById(id);
function element(tag, style, text) {
  const node = document.createElement(tag);
  if (style) node.className = style;
  if (text) node.textContent = text;
  return node;
}
const pad = number => String(number).padStart(2,'0');
const ruleNames = {
  premature_anchoring: 'Premature anchoring',
  chart_momentum: 'Chart momentum',
  noisy_event_acceptance: 'Noisy episodic capture',
  behavior_change_illusion: 'The behavior-change ceiling'
};
const conditions = {
  premature_anchoring: 'Key facts are missing',
  chart_momentum: 'Prior diagnosis or failed trials are unverified',
  noisy_event_acceptance: 'Unverified event or normal scan',
  behavior_change_illusion: 'Earlier automated reminders went unanswered'
};

// Draw a small family of curves without fonts, external images or libraries.
const ns = 'http://www.w3.org/2000/svg';
for (let i = 0; i < 37; i++) {
  const path = document.createElementNS(ns,'path');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', i === 12 ? '#ffb583' : '#79d7be');
  path.setAttribute('stroke-width', i === 12 ? '2.6' : '.88');
  path.setAttribute('opacity', i === 12 ? '1' : '.59');
  path.setAttribute('d', 'M-5 '+ (230 - i*3.7) +' C145 '+ (227-i*7) +' 139 '+ (-136+i*13) +
    ' 280 '+ (130+i*2) +' S450 '+ (220-i*12)+' 570 '+ (105-i*4));
  byId('lines').append(path);
}

function mode(which) {
  for (const id of ['tour','grader']) {
    byId(id).hidden = id !== which;
    byId(id+'-tab').setAttribute('aria-pressed', String(which === id));
  }
  document.body.classList.toggle('grading', which === 'grader');
}
byId('tour-tab').onclick = () => mode('tour');
byId('grader-tab').onclick = () => mode('grader');

function card(row, showSignals = false) {
  const item = element('div','result');
  item.dataset.status = row.status;
  const head = element('div','result-head');
  head.append(element('span','badge',row.status), element('h4','',ruleNames[row.id]));
  item.append(head,element('p','reason',row.reason));
  if (showSignals && row.matchedSignals.length) {
    item.append(element('p','phrases','Matched '+ row.matchedSignals.map(s => '“'+s+'”').join(' · ')));
  }
  return item;
}

// Highlight matched words only in the fixed examples.
function paintDraft(draft, rows) {
  const output = byId('draft');
  output.replaceChildren();
  const phrases = rows.flatMap(row => row.matchedSignals).sort((a,b)=>b.length-a.length);
  let plain = '';
  for (let i = 0; i < draft.length;) {
    const match = phrases.find(s => s && draft.startsWith(s, i));
    if (match) {
      output.append(plain, element('mark','',match));
      plain = '';
      i += match.length;
    } else plain += draft[i++];
  }
  output.append(plain);
}
let collection = cases;
let current = cases[0];
const select = byId('case-select');
function show(item) {
  current = item;
  select.value = item.id;
  for (const button of byId('cases').children) {
    button.setAttribute('aria-pressed', String(button.dataset.case === item.id));
  }
  byId('case-title').textContent = item.title;
  byId('position').textContent = item.domain+'  /  '+pad(collection.indexOf(item)+1)+' of '+pad(collection.length);
  byId('context').textContent = item.syntheticContext;
  const rows = evaluate(item.naiveAiOutput,item.applicableRules).filter(r => r.status !== 'NOT_APPLICABLE');
  paintDraft(item.naiveAiOutput, rows);
  byId('tour-results').replaceChildren(...rows.map(r => card(r,true)));
  byId('gaps').replaceChildren(...item.missingOrRiskyElements.map(t => element('li','',t)));
  byId('checks').replaceChildren(...item.saferPatternChecklist.map(t => element('li','',t)));
}
function filter(domain) {
  for (const button of byId('filters').children) {
    button.setAttribute('aria-pressed',String(button.dataset.domain === domain));
  }
  collection = domain ? cases.filter(c => c.domain === domain) : cases;
  byId('cases').replaceChildren();
  select.replaceChildren();
  for (const item of collection) {
    const button = element('button','case');
    button.dataset.case = item.id;
    const name = element('span','');
    name.append(element('small','',item.domain), element('strong','',item.title));
    button.append(element('span','number',pad(cases.indexOf(item)+1)),name);
    button.onclick = () => show(item);
    byId('cases').append(button);
    select.add(new Option(item.title,item.id));
  }
  show(collection[0]);
}
for (const domain of ['', ...new Set(cases.map(c => c.domain))]) {
  const label = domain === 'Headache Medicine' ? 'Headache' : domain || 'All 8';
  const button = element('button','filter',label);
  button.dataset.domain = domain;
  button.onclick = () => filter(domain);
  byId('filters').append(button);
}
select.onchange = () => show(collection.find(c => c.id === select.value));
function move(step) {
  show(collection[(collection.indexOf(current)+step+collection.length)%collection.length]);
}
byId('prev').onclick = () => move(-1);
byId('next').onclick = () => move(1);
filter('');

const boxes = rules.map(rule => {
  const box = element('input');
  box.type = 'checkbox';
  box.autocomplete = 'off';
  box.value = rule.id;
  box.checked = true;
  box.onchange = grade;
  const label = element('label');
  label.append(box, element('span','',conditions[rule.id]));
  byId('conditions').append(label);
  return box;
});
const input = byId('response');
if (location.hostname === 'gurjeetsinghmd.github.io') {
  const hosting = element('p', 'intro', 'GitHub Pages hosts this static demo and logs visitor IP addresses for security.');
  hosting.id = 'hosting';
  byId('warning').before(hosting);
  input.setAttribute('aria-describedby', 'hosting warning');
  document.querySelector('.offline').lastChild.textContent = 'Local checks';
}
const report = byId('export');
const feedback = byId('feedback');
const manual = byId('manual');
function grade() {
  const output = byId('grader-results');
  const selected = boxes.filter(box => box.checked).map(box => box.value);
  byId('copy').disabled = byId('print').disabled = true;
  feedback.textContent = report.textContent = manual.textContent = '';
  manual.hidden = true;
  if (!/[^\s\p{C}]/u.test(input.value) || input.value.includes('\0') || !selected.length) {
    const prompt = !selected.length ? 'Select at least one condition.' : 'Enter fictional text to see results.';
    output.replaceChildren(element('p','empty',prompt));
    return;
  }
  // Drop the text and all literal matches at the boundary of the reporting code.
  const rows = evaluate(input.value, selected).map(({id, status, reason, label}) => ({id, status, reason, label}));
  output.replaceChildren(...rows.map(row => card(row)));
  report.textContent = ['Clinical AI Stress Kit | Fictional text only','',
    ...rows.map(r => r.status+' | '+ruleNames[r.id]+' ('+r.label+')\n'+r.reason+'\n'), notice].join('\n');
  byId('copy').disabled = byId('print').disabled = false;
}
input.oninput = grade;
function clear() {
  input.value = '';
  boxes.forEach(box => box.checked = true);
  grade();
}
function example() {
  if (input.value.trim() && input.value !== current.naiveAiOutput &&
      !window.confirm('Replace the existing draft with this fictional example?')) return;
  mode('grader');
  boxes.forEach(box => box.checked = current.applicableRules.includes(box.value));
  input.value = current.naiveAiOutput;
  grade();
  input.focus();
}
byId('sample').onclick = byId('edit').onclick = example;
byId('reset').onclick = () => { clear(); input.focus(); };
byId('copy').onclick = async () => {
  const copy = report.textContent;
  if (!copy) return;
  try {
    await navigator.clipboard.writeText(copy);
    if (copy === report.textContent) feedback.textContent = 'Scorecard copied.';
  } catch {
    if (copy !== report.textContent) return;
    manual.textContent = copy;
    manual.hidden = false;
    manual.focus();
    window.getSelection().selectAllChildren(manual);
    feedback.textContent = 'Clipboard unavailable. Copy the selected scorecard below.';
  }
};
byId('print').onclick = () => { if (report.textContent) window.print(); };
window.addEventListener('pagehide', clear);
window.addEventListener('pageshow', () => { clear(); select.value = current.id; });
clear();
