import test from 'node:test';
import assert from 'node:assert/strict';
import {maskToNifti} from './export.js';
import {readNifti} from './nifti.js';
import {REF_AFFINE, REF_SHAPE, REF_SIZE, maskCount, sphereMask} from './grid.js';
import {overlapWithAtlas, dice} from './roi.js';
import {REF_GRID, refIndex} from './grid.js';

test('an exported ROI mask reads back as the same label image', async () => {
  const mask = sphereMask([-24, -4, -20], 6);
  const image = await readNifti(await maskToNifti(mask).arrayBuffer());
  assert.deepEqual(image.shape, REF_SHAPE);
  assert.deepEqual(image.affine, REF_AFFINE);
  assert.equal(image.isLabels, true);
  assert.deepEqual(image.ids, [1]);
  assert.equal(image.data.length, REF_SIZE);
  assert.equal(maskCount(image.data), maskCount(mask));
});

test('readNifti rejects what it cannot place in space', async () => {
  await assert.rejects(readNifti(new ArrayBuffer(100)), /too-short/);
  await assert.rejects(readNifti(new ArrayBuffer(400)), /not-nifti1/);
});

test('overlap and Dice are exact on hand-built volumes', () => {
  const data = new Uint16Array(REF_SIZE);
  for (let x = 0; x < 20; x += 2) data[refIndex(x, 0, 0)] = 1;
  for (let x = 20; x < 40; x += 2) data[refIndex(x, 0, 0)] = 2;
  const atlas = {grid: REF_GRID, data, maxId: 2, byId: new Map([[1, {id: 1}], [2, {id: 2}]])};
  const mask = new Uint8Array(REF_SIZE);
  for (let x = 10; x < 30; x += 2) mask[refIndex(x, 0, 0)] = 1;
  const rows = overlapWithAtlas(mask, 10, atlas);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.voxels, 5);
    assert.equal(row.ofRoi, 0.5);
    assert.equal(row.ofRegion, 0.5);
    assert.equal(row.dice, 0.5);
  }
  const other = new Uint8Array(REF_SIZE);
  for (let x = 20; x < 40; x += 2) other[refIndex(x, 0, 0)] = 1;
  assert.deepEqual(dice(mask, other), {a: 10, b: 10, both: 5, dice: 0.5, jaccard: 5 / 15});
});
