import test from 'node:test';
import assert from 'node:assert/strict';
import {pickingAtlas, focusAt} from './store.js';

test('zero opacity and hidden layers cannot supply a picked label', () => {
  const dk = {kind: 'atlas', atlasId: 'dk', opacity: 0.8, visible: true};
  const yeo = {...dk, atlasId: 'yeo7'};
  assert.equal(pickingAtlas([dk, yeo], 'dk'), 'dk');
  assert.equal(pickingAtlas([{...dk, visible: false}, yeo], 'dk'), 'yeo7');
  assert.equal(pickingAtlas([dk, {...yeo, opacity: 0}], 'yeo7'), 'dk');
  assert.equal(pickingAtlas([], 'dk'), undefined);
  assert.deepEqual(focusAt([-38.4, 3, 7.2], null), {type: 'sphere', center: [-38.4, 3, 7.2], radius: 8});
});
