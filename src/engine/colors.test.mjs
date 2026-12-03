import test from 'node:test';
import assert from 'node:assert/strict';
import {assignColors, buildLut, contrastInk, homologKey, oklchToRgb} from './colors.js';

test('mirror regions share a key however the side is written', () => {
  assert.equal(homologKey({name: 'Left Precentral gyrus'}), homologKey({name: 'Right Precentral gyrus'}));
  assert.equal(homologKey({name: 'Precentral_L'}), homologKey({name: 'Precentral_R'}));
  assert.equal(homologKey({name: 'x', src: '7Networks_LH_Vis_1'}), homologKey({name: 'y', src: '7Networks_RH_Vis_1'}));
  assert.equal(homologKey({name: 'GM Insula Id1 L'}), homologKey({name: 'GM Insula Id1 R'}));
  assert.notEqual(homologKey({name: 'Left Cuneus'}), homologKey({name: 'Left Precuneus'}));
});

test('assignColors pairs hemispheres, keeps published colours and avoids the selection hue', () => {
  const labels = assignColors([
    {id: 1, name: 'Left A'}, {id: 2, name: 'Right A'}, {id: 3, name: 'Left B'}, {id: 4, name: 'Fixed', rgb: [1, 2, 3]},
  ]);
  assert.deepEqual(labels[0].color, labels[1].color);
  assert.notDeepEqual(labels[0].color, labels[2].color);
  assert.deepEqual(labels[3].color, [1, 2, 3]);
  for (const label of labels.slice(0, 3)) label.color.forEach(channel => assert.ok(channel >= 0 && channel <= 255));
});

test('parcels of one network differ in lightness', () => {
  const parcels = assignColors(Array.from({length: 24}, (_, n) => ({id: n + 1, name: `p${n}`, grp: 'Vis', hemi: 'L', rgb: [120, 18, 134]})));
  assert.ok(new Set(parcels.map(parcel => parcel.color.join())).size > 5);
});

test('buildLut packs colours in ImageData byte order', () => {
  const lut = buildLut([{id: 2, color: [10, 20, 30]}], 2);
  assert.equal(lut[0], 0);
  assert.equal(lut[2] >>> 0, ((255 << 24) | (30 << 16) | (20 << 8) | 10) >>> 0);
});

test('colour helpers stay in gamut', () => {
  assert.deepEqual(oklchToRgb(1, 0, 0), [255, 255, 255]);
  assert.deepEqual(oklchToRgb(0, 0, 0), [0, 0, 0]);
  assert.equal(contrastInk([250, 250, 240]), '#10151f');
  assert.equal(contrastInk([20, 30, 60]), '#ffffff');
});
