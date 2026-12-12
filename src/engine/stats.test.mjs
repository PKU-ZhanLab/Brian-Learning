import test from 'node:test';
import assert from 'node:assert/strict';
import {displayMap, associationZ, erfc, fdrThreshold, twoTailedP} from './stats.js';

test('associationZ matches the signed square root of chi-square', () => {
  // 2x2 table: group 40/100 with the property, rest 60/900.
  const both = 40,
    group = 100,
    property = 100,
    total = 1000;
  const table = [
    [40, 60],
    [60, 840],
  ];
  const rows = [100, 900],
    cols = [100, 900];
  let chi2 = 0;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      const expected = (rows[r] * cols[c]) / total;
      chi2 += (table[r][c] - expected) ** 2 / expected;
    }
  }
  assert.ok(Math.abs(associationZ(both, group, property, total) - Math.sqrt(chi2)) < 1e-9);
});

test('associationZ is zero under independence and negative when rarer in the group', () => {
  assert.equal(associationZ(10, 100, 100, 1000), 0);
  assert.ok(associationZ(2, 100, 100, 1000) < 0);
  assert.equal(associationZ(0, 0, 10, 100), 0);
  assert.equal(associationZ(5, 100, 100, 100), 0);
});

test('erfc agrees with reference values', () => {
  const reference = [
    [0, 1],
    [0.5, 0.4795001222],
    [1, 0.157299207],
    [2, 0.004677735],
    [3, 2.2090497e-5],
    [4, 1.54172579e-8],
  ];
  for (const [x, expected] of reference) {
    assert.ok(
      Math.abs(erfc(x) - expected) / expected < 2e-3 || Math.abs(erfc(x) - expected) < 2e-7,
      `erfc(${x}) = ${erfc(x)}`,
    );
  }
  assert.ok(Math.abs(twoTailedP(1.959964) - 0.05) < 1e-4);
});

test('fdrThreshold follows Benjamini-Hochberg', () => {
  // Nothing extreme: nothing survives.
  assert.equal(fdrThreshold(Float32Array.from([0.1, 0.5, 1.0, 1.2]), 0.05), Infinity);
  // Three strong effects among 100 nulls survive; the cut is the weakest of them.
  const values = new Float32Array(103).fill(0.3);
  values[0] = 6;
  values[1] = 5.5;
  values[2] = 5;
  assert.equal(fdrThreshold(values, 0.01), 5);
});

test('no discoveries do not turn into a claimed FDR map', () => {
  assert.equal(fdrThreshold(Float32Array.from([0.01, 0.5, 1, 1.6]), 0.01), Infinity);
  for (const threshold of [null, Infinity, NaN]) {
    const view = displayMap({threshold, max: 5});
    assert.equal(view.corrected, false);
    assert.equal(view.visible, false);
  }
  assert.deepEqual(displayMap({threshold: 3.152, max: 4}), {corrected: true, visible: true, threshold: 3.152});
});
