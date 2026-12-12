import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {translate} from './i18n.js';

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
