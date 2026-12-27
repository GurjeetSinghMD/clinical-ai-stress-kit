// Embed the same rules and invented examples used by the command line.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const quote = value => JSON.stringify(value).replaceAll('<', '\\u003c');
const footer = read('ui/footer.html');
assert.ok(footer.includes(read('LICENSE')), 'The standalone license must match LICENSE.');
const slots = {
  STYLE: read('ui/styles.css'),
  CASES: quote(JSON.parse(read('cases.json'))),
  NOTICE: read('ui/scorecard.txt'),
  WARNING: read('ui/input-warning.txt'),
  NOTICE_JS: quote(read('ui/scorecard.txt')),
  FOOTER: footer,
  ENGINE: read('stress-rules.mjs').replace(/^export (?=(?:const|function) )/gm, ''),
  UI: read('ui/app.js')
};
const output = read('ui/page.html').replace(/@@([A-Z_]+)@@/g, (_, key) => {
  assert.ok(Object.hasOwn(slots, key), 'Unrecognized template field');
  return slots[key];
}) + '\n';
assert.equal(output.match(/<\/script>/gi)?.length, 1);
const index = new URL('index.html', import.meta.url);
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(index, 'utf8') === output, true, 'Run node build.mjs to refresh index.html');
} else {
  writeFileSync(index, output);
}
