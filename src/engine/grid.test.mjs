import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REF_AFFINE, REF_GRID, REF_SIZE, indexToWorld, invertAffine, makeGrid, maskAnchor, maskCount, refIndex, refWorld,
  resampleToRef, sampleLinear, sphereMask, worldToIndex,
} from './grid.js';

test('invertAffine undoes an oblique affine', () => {
  const affine = [1.8, 0.2, -0.1, -88, -0.15, 2.1, 0.3, -120, 0.05, -0.25, 1.9, -70, 0, 0, 0, 1];
  const inverse = invertAffine(affine);
  const point = [12.5, -33, 41];
  const voxel = [0, 1, 2].map(r => inverse[r * 4] * point[0] + inverse[r * 4 + 1] * point[1] + inverse[r * 4 + 2] * point[2] + inverse[r * 4 + 3]);
  const back = [0, 1, 2].map(r => affine[r * 4] * voxel[0] + affine[r * 4 + 1] * voxel[1] + affine[r * 4 + 2] * voxel[2] + affine[r * 4 + 3]);
  back.forEach((value, n) => assert.ok(Math.abs(value - point[n]) < 1e-9));
  assert.throws(() => invertAffine([1, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]));
});

test('the reference grid maps MNI millimetres to voxels and back', () => {
  assert.equal(REF_GRID.size, REF_SIZE);
  assert.equal(REF_GRID.voxelVolume, 8);
  const index = worldToIndex(REF_GRID, -38, -22, 56);
  assert.equal(index, refIndex(-38, -22, 56));
  assert.deepEqual(indexToWorld(REF_GRID, index), [-38, -22, 56]);
  assert.deepEqual(refWorld(index), [-38, -22, 56]);
  assert.equal(refIndex(0, 0, 0), 45 + 91 * (63 + 109 * 36));
  assert.equal(worldToIndex(REF_GRID, 200, 0, 0), -1);
  assert.equal(refIndex(-91.5, 0, 0), -1);
});

test('left stays left: a negative x is a low voxel index in RAS+ volumes', () => {
  const left = worldToIndex(REF_GRID, -40, 0, 0) % 91;
  const right = worldToIndex(REF_GRID, 40, 0, 0) % 91;
  assert.ok(left < 45 && right > 45);
});

test('resampleToRef copies a matching grid and samples a finer one at voxel centres', () => {
  const same = new Uint16Array(REF_SIZE);
  same[refIndex(10, 20, 30)] = 7;
  assert.equal(resampleToRef(REF_GRID, same)[refIndex(10, 20, 30)], 7);

  const fine = makeGrid([181, 217, 181], [1, 0, 0, -90, 0, 1, 0, -126, 0, 0, 1, -72, 0, 0, 0, 1]);
  const data = new Uint8Array(fine.size);
  data[worldToIndex(fine, 10, 20, 30)] = 5;
  data[worldToIndex(fine, 11, 20, 30)] = 9;
  const ref = resampleToRef(fine, data);
  assert.equal(ref[refIndex(10, 20, 30)], 5);
  assert.equal(maskCount(ref), 1);
});

test('sampleLinear interpolates between voxel centres', () => {
  const data = new Float32Array(REF_SIZE);
  data[refIndex(0, 0, 0)] = 10;
  assert.equal(sampleLinear(REF_GRID, data, 0, 0, 0), 10);
  assert.ok(Math.abs(sampleLinear(REF_GRID, data, 1, 0, 0) - 5) < 1e-6);
  assert.equal(sampleLinear(REF_GRID, data, 500, 0, 0), 0);
});

test('sphereMask holds about a sphere of voxels and never comes back empty', () => {
  const mask = sphereMask([20, -30, 10], 10);
  const expected = ((4 / 3) * Math.PI * 1000) / 8;
  assert.ok(Math.abs(maskCount(mask) - expected) / expected < 0.12);
  assert.deepEqual(maskAnchor(mask), [20, -30, 10]);
  assert.equal(maskCount(sphereMask([1, 1, 1], 0.2)), 1);
  assert.equal(REF_AFFINE[3], -90);
});
