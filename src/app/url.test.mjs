import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeUrl, encodeUrl} from './url.js';

const base = {
  cursor: [-38, -22, 56],
  layers: [
    {id: 'atlas:dk', kind: 'atlas', atlasId: 'dk', visible: true, opacity: 0.85, mode: 'fill'},
    {id: 'atlas:ho-cort', kind: 'atlas', atlasId: 'ho-cort', visible: false, opacity: 1, mode: 'outline'},
    {id: 'map:term', kind: 'map'},
  ],
  activeAtlas: 'dk',
  focus: null,
  layout: 'both',
  glass: null,
  pins: [],
  tab: 'function',
};

test('a view survives the trip through the URL', () => {
  const state = {
    ...base,
    focus: {type: 'region', atlasId: 'ho-cort', regionId: 55},
    layout: '3d',
    glass: true,
    tab: 'papers',
    camera: [-82, 36, 38, 470],
    pins: [{atlasId: 'dk', regionId: 23}, {type: 'sphere', center: [10, -20, 30], radius: 8}],
  };
  const decoded = decodeUrl(encodeUrl(state));
  assert.deepEqual(decoded.cursor, state.cursor);
  assert.deepEqual(decoded.layers, state.layers.slice(0, 2));
  assert.equal(decoded.activeAtlas, 'dk');
  assert.deepEqual(decoded.focus, state.focus);
  assert.equal(decoded.layout, '3d');
  assert.equal(decoded.glass, true);
  assert.equal(decoded.tab, 'papers');
  assert.deepEqual(decoded.camera, [-82, 36, 38, 470]);
  assert.deepEqual(decoded.pins, [{type: 'region', atlasId: 'dk', regionId: 23}, {type: 'sphere', center: [10, -20, 30], radius: 8}]);
});

test('each kind of focus round-trips', () => {
  for (const focus of [
    {type: 'sphere', center: [-24, -4, -20], radius: 6},
    {type: 'paper', study: 9412517},
    {type: 'term', term: 'working memory'},
    {type: 'compare'},
  ]) {
    assert.deepEqual(decodeUrl(encodeUrl({...base, focus})).focus, focus);
  }
});

test('junk in the hash is ignored rather than trusted', () => {
  assert.deepEqual(decodeUrl(''), {});
  const decoded = decodeUrl('#c=1,2&l=<script>~f~50,dk~x~900&a=../etc&f=r~dk~abc&v=sideways&p=q~1,s~1~2~3~999');
  assert.equal(decoded.cursor, undefined);
  assert.deepEqual(decoded.layers, [{id: 'atlas:dk', kind: 'atlas', atlasId: 'dk', visible: true, opacity: 1, mode: 'fill'}]);
  assert.equal(decoded.activeAtlas, undefined);
  assert.equal(decoded.focus, undefined);
  assert.equal(decoded.layout, undefined);
  assert.deepEqual(decoded.pins, []);
  assert.equal(decoded.glass, null);
});
