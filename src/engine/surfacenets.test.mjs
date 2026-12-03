import test from 'node:test';
import assert from 'node:assert/strict';
import {labelBounds, meshFromLabels, signedVolume, surfaceNets} from './surfacenets.js';
import {REF_SIZE, refIndex, sphereMask} from './grid.js';

test('a single voxel becomes a closed, outward-facing octahedron-like cell', () => {
  const dims = [3, 3, 3];
  const inside = new Uint8Array(27);
  inside[13] = 1;
  const mesh = surfaceNets(inside, dims);
  assert.equal(mesh.positions.length / 3, 8);
  assert.equal(mesh.indices.length / 3, 12);
  assert.ok(signedVolume(mesh.positions, mesh.indices) > 0);
});

test('a sphere mask meshes to roughly its own volume, centred where it should be', () => {
  const mask = sphereMask([20, -30, 10], 12);
  const mesh = meshFromLabels(mask, 1);
  const volume = signedVolume(mesh.positions, mesh.indices);
  const expected = (4 / 3) * Math.PI * 12 ** 3;
  assert.ok(volume > 0.6 * expected && volume < 1.2 * expected, `volume ${volume} vs ${expected}`);
  let cx = 0, cy = 0, cz = 0;
  const count = mesh.positions.length / 3;
  for (let v = 0; v < mesh.positions.length; v += 3) {
    cx += mesh.positions[v];
    cy += mesh.positions[v + 1];
    cz += mesh.positions[v + 2];
  }
  assert.ok(Math.abs(cx / count - 20) < 1 && Math.abs(cy / count + 30) < 1 && Math.abs(cz / count - 10) < 1);
});

test('labelBounds finds each label box and meshFromLabels honours it', () => {
  const labels = new Uint16Array(REF_SIZE);
  labels[refIndex(-40, 0, 0)] = 3;
  labels[refIndex(-38, 0, 0)] = 3;
  labels[refIndex(10, 20, 30)] = 7;
  const bounds = labelBounds(labels, 7);
  assert.deepEqual([...bounds.slice(18, 24)], [25, 26, 63, 63, 36, 36]);
  assert.deepEqual([...bounds.slice(42, 48)], [50, 50, 73, 73, 51, 51]);
  const mesh = meshFromLabels(labels, 3, [...bounds.slice(18, 24)]);
  assert.ok(mesh.indices.length > 0);
  assert.equal(meshFromLabels(labels, 5), null);
});
