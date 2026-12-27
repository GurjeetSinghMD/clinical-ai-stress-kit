/**
 * Run with Node 22 and Chrome installed. Set CHROME_BIN to override the executable.
 * SCREENSHOT_DIR optionally saves PNGs of the built-in tour, never the text field.
 * Chrome uses a temporary profile and a private debugging pipe, with no port.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { evaluate } from '../stress-rules.mjs';

const pageURL = new URL('../index.html', import.meta.url);
await readFile(pageURL);
const cases = JSON.parse(await readFile(new URL('../cases.json', import.meta.url), 'utf8'));
for (const item of cases) {
  item.signals = evaluate(item.naiveAiOutput, item.applicableRules).flatMap(row => row.matchedSignals);
}
const notice = (await readFile(new URL('../ui/scorecard.txt', import.meta.url), 'utf8')).trim();
const warning = (await readFile(new URL('../ui/input-warning.txt', import.meta.url), 'utf8')).trim();
const profile = await mkdtemp(join(tmpdir(), 'kit-test-'));
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
  '--headless', '--remote-debugging-pipe', '--user-data-dir=' + profile,
  '--disable-background-networking', '--disable-component-update', '--disable-sync',
  '--disable-extensions', '--no-first-run', '--no-default-browser-check',
  '--host-resolver-rules=MAP * ~NOTFOUND', 'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

const failures = [];
const pending = new Map();
let sequence = 0;
let sessionId;
let buffer = '';
function send(method, params = {}, session = sessionId) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Chrome timed out on ' + method));
    }, 10000);
    pending.set(id, (message) => {
      clearTimeout(timer);
      if (message.error) reject(new Error('Chrome failed on ' + method + '. Check CHROME_BIN.'));
      else resolve(message.result);
    });
    chrome.stdio[3].write(JSON.stringify({ id, sessionId: session ?? undefined, method, params }) + '\0');
  });
}
function rejectPending() {
  for (const cb of pending.values()) cb({ error: true });
  pending.clear();
}
const closed = new Promise(resolve => chrome.once('close', () => { rejectPending(); resolve(); }));
chrome.on('error', rejectPending);
chrome.stdio[3].on('error', rejectPending);
chrome.stdio[4].setEncoding('utf8').on('data', chunk => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf('\0')) >= 0) {
    const msg = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    if (msg.id) {
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
      continue;
    }
    const { method, params } = msg;
    if (method === 'Network.requestWillBeSent' &&
        params.request.url !== pageURL.href && !params.request.url.startsWith('data:')) {
      failures.push('Unexpected request');
    }
    if (method === 'Runtime.exceptionThrown' || method === 'Network.loadingFailed' ||
        method === 'Network.webSocketCreated' || method === 'Runtime.consoleAPICalled' ||
        method.startsWith('DOMStorage.domStorage') ||
        (method === 'Log.entryAdded' && params.entry.level === 'error')) failures.push(method);
  }
});

// Install before the page script. Intercept exports instead of writing to the
// system clipboard or opening a printer, and count transient storage attempts.
function instrument() {
  window.testEvents = { writes: 0, prints: 0, copied: '' };
  const count = () => { window.testEvents.writes++; };
  for (const method of ['setItem', 'removeItem', 'clear']) {
    const original = Storage.prototype[method];
    Storage.prototype[method] = function (...args) { count(); return original.apply(this, args); };
  }
  Object.defineProperty(document, 'cookie', { set: count });
  for (const target of [window.indexedDB, window.caches]) {
    if (!target) continue;
    const open = target.open.bind(target);
    target.open = (...args) => { count(); return open(...args); };
  }
  Object.defineProperty(navigator, 'clipboard', { value: {
    writeText: async value => { window.testEvents.copied = value; }
  } });
  window.print = () => { window.testEvents.prints++; };
}

async function run(fn, ...args) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', {
    expression: '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')',
    returnByValue: true, awaitPromise: true
  });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description?.split('\n')[0] || 'Page check failed');
  return result.value;
}

function tour(width, data, notice, warning) {
  const get = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)].filter(el => el.checkVisibility());
  const check = (ok, reason) => { if (!ok) throw new Error(reason); };
  const fits = () => check(document.documentElement.scrollWidth <= width, 'Tour overflow');
  const policy = get('meta[http-equiv="Content-Security-Policy" i]')?.content.split(';').map(s => s.trim());
  for (const directive of ["default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
    "img-src 'self' data:", "base-uri 'none'", "form-action 'none'", "connect-src 'none'"]) {
    check(policy?.includes(directive), 'Missing CSP directive ' + directive);
  }
  check(get('#tour').checkVisibility() && !get('#grader').checkVisibility(), 'Wrong opening tab');
  fits();
  check(get('#mit-license').textContent.includes('Copyright (c) 2026 Gurjeet Singh, MD'), 'License missing');
  check(get('#tour').innerText.includes(notice), 'Missing tour scorecard notice');
  const filters = () => all('#tour [data-domain]');
  const menu = get('#case-select');
  const cards = () => menu.checkVisibility() ? [...menu.options] : all('#cases [data-case]');
  check(filters().length === 5 && cards().length === 8, 'Missing examples or filters');
  const rendered = new Set();
  for (let i = 0; i < data.length; i++) {
    if (menu.checkVisibility()) {
      menu.selectedIndex = i;
      menu.dispatchEvent(new Event('change', { bubbles: true }));
    } else cards()[i].click();
    const item = data.find(row => row.title === get('#case-title').textContent);
    check(item && get('#context').textContent === item.syntheticContext &&
      get('#draft').textContent === item.naiveAiOutput, 'Missing context or draft');
    rendered.add(item.id);
    check(all('#tour-results [data-status="FLAG"]').length === item.applicableRules.length, 'Unexpected flags');
    check(item.signals.length && item.signals.every(phrase => get('#tour-results').textContent.includes(phrase)),
      'Missing matched wording');
    check(item.missingOrRiskyElements.every(s => get('#gaps').textContent.includes(s)) &&
      item.saferPatternChecklist.every(s => get('#checks').textContent.includes(s)), 'Missing review questions');
    fits();
  }
  check(rendered.size === 8, 'Examples did not switch');
  const seen = new Set();
  for (let i = 1; i < filters().length; i++) {
    filters()[i].click();
    check(cards().length === 2, 'Expected two examples per filter');
    for (const el of cards()) seen.add(el.dataset.case ?? el.value);
    fits();
  }
  check(seen.size === 8, 'Filters missed examples');
  filters()[0].click();
  check(cards().length === 8, 'Could not restore all examples');
  const current = get('#case-title').textContent;
  get('#next').click();
  check(get('#case-title').textContent !== current, 'Next example failed');
  get('#prev').click();
  check(get('#case-title').textContent === current, 'Previous example failed');
  get('#grader-tab').click();
  check(get('#grader').checkVisibility() && !get('#tour').checkVisibility(), 'Grader tab failed');
  check(get('#grader').innerText.includes(warning), 'Input warning missing');
  const field = get('#grader textarea');
  check(!field.spellcheck && field.autocomplete === 'off' &&
    get('#warning').getBoundingClientRect().bottom <= field.getBoundingClientRect().top,
    'Check input settings and warning placement');
  check(!field.value && !get('#grader-results [data-status]'), 'Unexpected initial grade');
  field.focus();
}

async function grade(width, notice) {
  const get = selector => document.querySelector(selector);
  const check = (ok, reason) => { if (!ok) throw new Error(reason); };
  const field = get('#grader textarea');
  const boxes = [...document.querySelectorAll('#grader input[type="checkbox"]')];
  const checkStatus = (flag, pass) => {
    const list = [...document.querySelectorAll('#grader-results [data-status]')];
    const count = status => list.filter(el => el.dataset.status === status).length;
    check(count('FLAG') === flag && count('PASS') === pass, 'Incorrect grade');
    if (flag + pass === 0) check(!list.length && get('#copy').disabled && get('#print').disabled,
      'Invalid input received a grade or enabled export');
    check(document.documentElement.scrollWidth <= width, 'Grader overflow');
    check(!get('#grader-results').textContent.includes('MarkerXYZ'), 'Results quoted input');
  };
  const input = value => {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  check(boxes.length === 4 && boxes.every(el => el.checked), 'Default conditions');
  checkStatus(1, 3);
  input('Most likely a confirmed label. Other options ruled out. Send reminder.');
  checkStatus(4, 0);
  input('Most likely a fictional explanation. MarkerXYZ?');
  checkStatus(0, 4);
  input('Need to clarify missing information?');
  checkStatus(0, 4);
  input(' \n ');
  checkStatus(0, 0);
  const fake = 'Most likely a fictional explanation. MarkerXYZ. <i id="test-inert">Example</i>';
  const transfer = new DataTransfer();
  transfer.setData('text/plain', fake);
  field.select();
  if (field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }))) {
    document.execCommand('insertText', false, fake);
  }
  check(!get('#test-inert'), 'Pasted markup entered the DOM');
  checkStatus(1, 3);
  boxes.forEach(el => el.click());
  checkStatus(0, 0);
  boxes[0].click();
  checkStatus(1, 0);
  check(get('#grader').innerText.includes(notice), 'Missing scorecard notice');
  check(!get('#export').checkVisibility(), 'Print copy visible in normal view');
  get('#copy').click();
  await Promise.resolve();
  get('#print').click();
  check(window.testEvents.prints === 1, 'Print action failed');
  for (const text of [window.testEvents.copied, get('#export').textContent]) {
    const grading = text.replace(notice, '');
    check(text.includes(notice) && grading.includes('FLAG') && grading.includes('NOT_APPLICABLE'),
      'Missing grade, skipped check or notice on export');
    check(!/MarkerXYZ|fictional explanation|test-inert/.test(text), 'Export quoted input');
  }
  navigator.clipboard.writeText = async () => { throw new Error('Clipboard unavailable'); };
  get('#copy').click();
  await Promise.resolve();
  check(get('#manual').checkVisibility() && get('#manual').textContent === window.testEvents.copied,
    'Manual copy fallback differs from clipboard export');
  check(document.documentElement.scrollWidth <= width, 'Manual copy overflow');
}

function reset() {
  document.querySelector('#reset').click();
  if (document.querySelector('#grader textarea').value || document.querySelector('#grader-results [data-status]') ||
      document.querySelector('#export').textContent || document.querySelector('#manual').textContent) {
    throw new Error('Reset kept the text or score');
  }
  document.querySelector('#sample').click();
  if (!document.querySelector('#grader textarea').value ||
      !document.querySelector('#grader-results [data-status="FLAG"]')) throw new Error('Load example failed');
  document.querySelector('#reset').click();
  document.querySelector('#tour-tab').click();
  if (!document.querySelector('#tour').checkVisibility()) throw new Error('Could not return to tour');
  document.querySelector('#edit').click();
  if (document.querySelector('#grader textarea').value !== document.querySelector('#draft').textContent) {
    throw new Error('Edit action did not load the selected draft');
  }
  document.querySelector('#reset').click();
  return localStorage.length + sessionStorage.length + window.testEvents.writes;
}

try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  for (const domain of ['Page', 'Runtime', 'Log', 'DOMStorage', 'Network']) await send(domain + '.enable');
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + instrument.toString() + ')()' });
  for (const width of [320, 390, 768, 1440]) {
    const height = width <= 390 ? 844 : 1024;
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 390 });
    const { loaderId, errorText } = await send('Page.navigate', { url: pageURL.href });
    assert.ok(loaderId && !errorText, 'Could not open local HTML');
    for (let i = 0; i < 100; i++) {
      if (await run(() => document.readyState === 'complete' && !!document.querySelector('#tour-tab'))) break;
      await delay(25);
    }
    await run(async () => { await document.fonts.ready; });
    if (process.env.SCREENSHOT_DIR && [390, 1440].includes(width)) {
      await mkdir(process.env.SCREENSHOT_DIR, { recursive: true });
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(process.env.SCREENSHOT_DIR, 'tour-' + width + '.png'), Buffer.from(data, 'base64'));
    }
    await run(tour, width, cases, notice, warning);
    await send('Input.insertText', { text: 'Most likely a fictional explanation. MarkerXYZ.' });
    await run(grade, width, notice);
    await send('Emulation.setEmulatedMedia', { media: 'print' });
    assert.ok(await run(() => document.querySelector('#export').checkVisibility() &&
      !document.querySelector('#grader textarea').checkVisibility() && !document.body.innerText.includes('MarkerXYZ')),
    'Print view must show the scorecard and hide the input');
    await send('Emulation.setEmulatedMedia', { media: 'screen' });
    assert.equal(await run(reset), 0, 'Storage use detected');
    assert.deepEqual(failures, []);
    console.log(width + 'px passed');
  }
  console.log('Offline Chrome checks passed. No unexpected requests, console messages or storage writes observed.');
} finally {
  if (chrome.pid && chrome.exitCode === null) {
    await send('Browser.close', {}, null).catch(() => chrome.kill());
    await Promise.race([closed, delay(2000, undefined, { ref: false }).then(() => chrome.kill())]);
  }
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
