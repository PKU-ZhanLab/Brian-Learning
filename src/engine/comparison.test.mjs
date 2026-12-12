import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {makeGrid, REF_GRID, maskCount, worldToIndex} from './grid.js';
import {maskToNifti} from './export.js';
import {readNifti} from './nifti.js';
import {sampleMask, compare, FINE_GRID, intersectionMask, sharedPoint} from './comparison.js';

const read = f => readFileSync(new URL('../../public/data/' + f, import.meta.url));
const registry = JSON.parse(read('v5/registry.json'));
const a = registry.atlases.find(t => t.id === 'aal3');
const grid = makeGrid(a.shape, a.affine);
const bytes = gunzipSync(read(a.file));
const data = a.dtype === 'uint16' ? new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2) : bytes;
const label = value => ({grid, data, value, type: 'region'});

test('AAL3 #134 does not acquire a voxel from #132 at any resolution', async () => {
  const small = label(134);
  assert.equal(data[worldToIndex(grid, 4, -10, -4)], 132);
  assert.equal(maskCount(sampleMask(small, REF_GRID)), 0);
  const native = sampleMask(small, grid);
  assert.equal(maskCount(native), 7);
  const result = compare([small, label(132)]);
  assert.deepEqual(result.counts, [7, 429]);
  assert.equal(result.sharedGrid, true);
  assert.equal(result.pairs[0].both, 0);
  assert.equal(result.pairs[0].dice, 0);
  assert.equal(compare([small, label(132)], '2').pairs[0].dice, null);
  const image = await readNifti(await maskToNifti(native, grid).arrayBuffer());
  assert.deepEqual(image.affine, a.affine);
  assert.deepEqual(image.shape, a.shape);
  assert.deepEqual(image.data, native);
});

test('disjoint singletons survive export without being rounded into the same mask', async () => {
  const grid = makeGrid([5, 5, 5], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const single = i => ({grid, data: Uint8Array.from({length: 125}, (_, n) => Number(n === i)), value: 1});
  const inputs = [single(31), single(62)];
  const result = compare(inputs);
  assert.deepEqual(result.counts, [1, 1]);
  assert.equal(result.pairs[0].jaccard, 0);
  assert.equal(maskCount(intersectionMask(...inputs, result.grid)), 0);
  const second = await readNifti(await maskToNifti(sampleMask(inputs[1], grid), grid).arrayBuffer());
  assert.equal(second.data[62], 1);
  assert.equal(second.data.length, 125);
  assert.throws(() => maskToNifti(new Uint8Array(10), grid));
});

test('one grid for the whole matrix, empty samples never count as zero overlap', () => {
  const sphere = {type: 'sphere', center: [4, -11, -5], radius: 8, grid: REF_GRID};
  const rois = [label(134), sphere, label(132)];
  const result = compare(rois);
  assert.equal(result.sharedGrid, false);
  assert.deepEqual(result.grid, FINE_GRID);
  assert.equal(result.pairs[0].both, 7);
  assert.equal(result.pairs[1].both, 0);
  assert.equal(result.pairs.length, 3);
  const coarse = compare(rois, '2');
  assert.equal(coarse.counts[0], 0);
  assert.equal(coarse.pairs[0].dice, null);
  assert.equal(coarse.pairs[0].jaccard, null);
  assert.ok(coarse.pairs[2].dice > 0);
});

test('a flipped anisotropic source keeps its affine and voxel volume on export', async () => {
  const grid = makeGrid([4, 4, 4], [-2, 0, 0, 4, 0, 0.5, 0, -1, 0, 0, 3, -3, 0, 0, 0, 1]);
  const mask = new Uint8Array(64);
  mask[30] = 1;
  const bytes = await maskToNifti(mask, grid).arrayBuffer();
  const view = new DataView(bytes);
  assert.deepEqual(
    [80, 84, 88].map(i => view.getFloat32(i, true)),
    [2, 0.5, 3],
  );
  assert.deepEqual((await readNifti(bytes)).affine, grid.affine);
});

test('a slice jump always lands on a measured intersection voxel', () => {
  const grid = makeGrid([5, 1, 1], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const disconnected = Uint8Array.from([1, 0, 0, 0, 1]);
  const p = sharedPoint(disconnected, grid);
  assert.equal(disconnected[worldToIndex(grid, ...p)], 1);
  assert.equal(sharedPoint(new Uint8Array(5), grid), null);
});
