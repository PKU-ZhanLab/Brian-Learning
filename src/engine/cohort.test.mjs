import test from 'node:test';
import assert from 'node:assert/strict';
import {spatialPopulation} from './cohort.js';

test('unknown space is kept in the library but excluded from both sides of spatial associations', () => {
  const study = {space: [2, 1, 0, 2, 1]};
  const args = [study, [0, 1, 2, 4, 5, 6], [0, 0, 0, 1, 1, 1], 2];
  const known = spatialPopulation(...args);
  assert.equal(known.size, 3);
  assert.deepEqual([...known.eligible], [0, 1, 1, 0, 1]);
  assert.deepEqual([...known.frequencies], [2, 2]);
  const all = spatialPopulation(...args, true);
  assert.deepEqual([...all.frequencies], [3, 3]);
  assert.equal(all.size, 5);
  assert.equal(study.space.length, 5);
});
