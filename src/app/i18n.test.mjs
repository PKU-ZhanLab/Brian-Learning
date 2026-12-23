import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {translate} from './i18n.js';

test('peak and study counts support numeric and formatted English singulars without changing Chinese', () => {
  assert.equal(translate('en', 'papers.peaksHere', {n: 1}), '1 peak here');
  assert.equal(translate('en', 'papers.peaksHere', {n: 2}), '2 peaks here');
  assert.equal(translate('en', 'search.studies', {n: '1'}), '1 study');
  assert.equal(translate('en', 'paper.unlabelled', {n: '1', atlas: 'DK'}), '1 coordinate falls outside DK labels');
  assert.equal(translate('en', 'library.regions', {n: '1,000'}), '1,000 regions');
  assert.equal(translate('zh', 'papers.peaksHere', {n: 1}), '此处 1 个坐标');
});

test('interface translation keys are unique, complete and use the same placeholders', () => {
  const keys = new Set();
  const file = readFileSync(new URL('./i18n.js', import.meta.url), 'utf8');
  for (const [, key] of file.matchAll(/^\s*'([^']+)': \[/gm)) {
    assert.ok(!keys.has(key), key);
    keys.add(key);
    const values = ['en', 'zh'].map(l => translate(l, key));
    for (const v of values) assert.ok(typeof v === 'string' && v && v !== key, key);
    const vars = s => (s.match(/\{\w+\}/g) || []).sort();
    assert.deepEqual(vars(values[0]), vars(values[1]), key);
  }
  assert.ok(keys.size > 190);
  // Check literal translation calls as well as the catalogue itself.
  for (const dir of ['app', 'panels', 'stage']) {
    const root = new URL('../' + dir + '/', import.meta.url);
    for (const file of readdirSync(root).filter(f => /\.jsx?$/.test(f))) {
      const code = readFileSync(new URL(file, root), 'utf8');
      for (const [, key] of code.matchAll(/\bt\(['"]([\w.-]+)['"]\s*[,)]/g))
        assert.ok(keys.has(key), file + ' missing ' + key);
    }
  }
});
