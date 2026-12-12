import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {positionPart, nextHidden} from './parts.js';
import {checkView, decodeUrl, encodeUrl} from '../app/url.js';
import {labelBounds, meshFromLabels} from '../engine/surfacenets.js';
import {toggleUsage, countActions, usage} from '../app/usage.js';

const url = '#c=-38,-22,56&l=aal3~f~85&a=aal3&f=r~aal3~1&parts=aal3~65~1~75';
test('exploded and hidden IDs persist in order with the correct atlas', () => {
  const state = decodeUrl(url);
  const byId = new Map([
    [1, {}],
    [75, {}],
  ]);
  const registry = {byId: new Map([['aal3', {byId}]])};
  assert.deepEqual(state.parts, {atlasId: 'aal3', gap: 65, hidden: [1, 75]});
  assert.equal(checkView(state, registry), null);
  assert.deepEqual(decodeUrl(encodeUrl({...state, pins: []})).parts, state.parts);
  for (const suffix of ['&medial=1', '&inflated=1', '~75', '~999', '~0'])
    assert.equal(checkView(decodeUrl(url + suffix), registry), 'invalid');
  assert.deepEqual(nextHidden([1, 75], 1), [75]);
  assert.deepEqual(nextHidden([1], 75), [1, 75]);
  assert.equal(decodeUrl('#inflated=1&medial=1').inflated, true);
});
test('exploded poses are invertible, independent of previous slider settings', () => {
  const mesh = new THREE.Object3D();
  mesh.userData.center = new THREE.Vector3(30, 10, -9);
  const p = new THREE.Vector3(31, 11, -10);
  for (const gap of [65, 100, 0]) {
    positionPart(mesh, gap);
    const shown = mesh.localToWorld(p.clone());
    assert.equal(shown.distanceTo(p) > 1e-6, gap > 0);
    assert.ok(mesh.worldToLocal(shown).distanceTo(p) < 1e-6);
  }
});
test('native one-voxel label survives part creation with its own affine', () => {
  const a = new Uint8Array(60);
  a[1 + 3 * (2 + 4 * 3)] = 7;
  const m = [1, 0, 0, -90, 0, 2, 0, -126, 0, 0, 3, -72, 0, 0, 0, 1];
  const b = labelBounds(a, 7, [3, 4, 5]);
  const {positions} = meshFromLabels(a, 7, b.subarray(42), [3, 4, 5], m);
  const v = new THREE.Box3().setFromArray(positions).getCenter(new THREE.Vector3());
  assert.ok(v.distanceTo(new THREE.Vector3(-89, -122, -63)) < 1e-4);
  assert.equal(
    a.reduce((s, n) => s + n, 0),
    7,
  );
});
test('local counts default off, never store content and can be erased', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k)},
    });
    const hit = () =>
      countActions({}, {focus: {type: 'region', regionId: 785}, parts: {hidden: [51]}, notes: 'private'});
    hit();
    assert.equal(data.size, 0);
    toggleUsage(true);
    hit();
    assert.deepEqual(usage(), [1, 0, 0, 1, 0, 0]);
    assert.equal([...data.values()][0], '[1,0,0,1,0,0]');
    toggleUsage(false);
    assert.equal(data.size, 0);
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  }
});
