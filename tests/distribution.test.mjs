import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8').trim();
test('Standalone file is reproducible from the checked-in rules, examples and interface', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../build.mjs', import.meta.url)), '--check']);
});

test('Every copy has the educational notice and the standalone license is complete', () => {
  const footer = read('ui/footer.html');
  const text = read('README.md').replace('[MIT License](./LICENSE)', 'MIT License');
  const paragraphs = [...footer.matchAll(/<p>(.*?)<\/p>/g)].map(m => m[1].replace(/<[^>]*>/g, ''));
  assert.equal(paragraphs.length, 4);
  for (const line of paragraphs) assert.ok(text.includes(line));
  assert.ok(footer.includes(read('LICENSE')));
  assert.ok(read('index.html').includes(footer));
  assert.ok(text.includes(read('ui/scorecard.txt')));
  for (const key of ['scorecard','input-warning']) {
    const notice = read('ui/'+key+'.txt');
    assert.ok(read('index.html').includes(notice));
    assert.ok(read('stress-check.mjs').includes(notice));
  }
});
