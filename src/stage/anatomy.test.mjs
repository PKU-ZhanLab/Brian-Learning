import {BrainScene} from './brainScene.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh, Vector3} from 'three';
import {showCerebellum, shellPose} from './anatomy.js';
test('automatic cerebellar visibility follows the visible atlas, and explicit choices win', () => {
  const registry = {
    byId: new Map([
      ['dk', {coverage: 'cortex'}],
      ['aal3', {coverage: 'whole'}],
      ['cerebellum', {coverage: 'cerebellum'}],
    ]),
  };
  const dk = {kind: 'atlas', atlasId: 'dk', visible: true};
  const aal = {...dk, atlasId: 'aal3'};
  assert.equal(showCerebellum({registry, layers: [dk, {...aal, visible: false}]}), false);
  assert.equal(showCerebellum({registry, layers: [dk, aal]}), true);
  assert.equal(showCerebellum({registry, layers: [dk], cerebellum: true}), true);
  assert.equal(showCerebellum({registry, layers: [dk, aal], cerebellum: false}), false);
  assert.equal(showCerebellum({registry, layers: [dk], focus: {type: 'region', atlasId: 'cerebellum'}}), true);
  assert.equal(showCerebellum({registry, layers: [dk, {kind: 'points', visible: true}]}), true);
});
test('medial poses expose both inward normals and map picked points back to their original MNI coordinates', () => {
  for (const [name, sign] of [
    ['left', -1],
    ['right', 1],
  ]) {
    const pose = shellPose(name, true, true);
    const m = new Mesh();
    m.rotation.z = pose.rotation;
    m.position.x = pose.x;
    m.updateMatrixWorld(true);
    const source = new Vector3(sign * 7, 30, 44),
      world = m.localToWorld(source.clone());
    assert.equal(Math.sign(world.x), sign);
    assert.ok(new Vector3(-sign, 0, 0).transformDirection(m.matrixWorld).y < -0.999);
    assert.ok(m.worldToLocal(world).distanceTo(source) < 1e-8);
    assert.deepEqual(shellPose(name, false, false), {x: 0, rotation: 0, visible: true});
  }
  assert.equal(shellPose('cerebellum', true, true).visible, false);
  assert.equal(shellPose('brainstem', true, true).visible, false);
  assert.equal(shellPose('brainstem', false, false).visible, true);
});

test('home clears a pan and zoom without publishing a zero camera vector', () => {
  const scene = Object.create(BrainScene.prototype);
  const emitted = [];
  Object.assign(scene, {
    camera: {position: new Vector3(400, 310, -50)},
    controls: {target: new Vector3(10, 20, 30), minDistance: 110, maxDistance: 1100, update() {}},
    callbacks: {onCameraEnd: view => emitted.push(view)},
    invalidate() {},
  });
  for (const spread of [false, true, false]) {
    scene.spread = spread;
    scene.setView('home');
    const view = emitted.at(-1);
    assert.equal(view[3], spread ? 960 : 470);
    assert.ok(Math.abs(Math.hypot(...view.slice(0, 3)) - 100) < 0.005);
    assert.deepEqual(view.slice(4), spread ? [0, 15, 8] : []);
  }
});
