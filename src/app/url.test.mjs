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
    pins: [
      {atlasId: 'dk', regionId: 23},
      {type: 'sphere', center: [10, -20, 30], radius: 8},
    ],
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
  assert.deepEqual(decoded.pins, [
    {type: 'region', atlasId: 'dk', regionId: 23},
    {type: 'sphere', center: [10, -20, 30], radius: 8},
  ]);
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
  assert.deepEqual(decoded.layers, [
    {id: 'atlas:dk', kind: 'atlas', atlasId: 'dk', visible: true, opacity: 1, mode: 'fill'},
  ]);
  assert.equal(decoded.activeAtlas, undefined);
  assert.equal(decoded.focus, undefined);
  assert.equal(decoded.layout, undefined);
  assert.deepEqual(decoded.pins, []);
  assert.equal(decoded.glass, null);
});

test('share preserves threshold, hidden layer, radiological convention and manual solid view', () => {
  const view = {
    ...base,
    glass: false,
    convention: 'radio',
    sampling: '1',
    lang: 'zh',
    focus: {type: 'term', term: 'motor'},
    layers: [
      ...base.layers.slice(0, 2),
      {id: 'map:term', kind: 'map', version: 'motor', threshold: 5.25, opacity: 0.71, visible: false},
    ],
  };
  const decoded = decodeUrl(encodeUrl(view));
  assert.deepEqual(decoded.overlay, {index: 2, visible: false, opacity: 0.71, threshold: 5.25});
  assert.equal(decoded.convention, 'radio');
  assert.equal(decoded.lang, 'zh');
  assert.equal(decoded.glass, false);
  assert.equal(decoded.sampling, '1');
  assert.equal(encodeUrl({...view, layers: view.layers.slice(0, 2), overlay: decoded.overlay}), encodeUrl(view));
});

test('no local image identifiers, coordinates or derived ROIs escape into a view link', () => {
  for (const patch of [
    {focus: {type: 'region', atlasId: 'user-1', regionId: 1}},
    {layers: [{id: 'map:user-2', kind: 'map', title: 'private.nii'}]},
    {pins: [{atlasId: 'user-2', regionId: 2}]},
    {layers: [{kind: 'atlas', atlasId: 'user-3', opacity: 1, visible: true}]},
  ])
    assert.equal(encodeUrl({...base, ...patch}), '#local=1');
  for (const hash of ['#local=1', '#c=1,2,3&l=dk~f~85,user-2~o~85&f=r~user-2~1', '#p=r~user-1~1']) {
    const view = decodeUrl(hash);
    assert.equal(view.unavailableView, 'local');
    assert.equal(view.focus, undefined);
  }
});

test('bad URLs never throw or allow maliciously large spheres, repeated layers or overlays', () => {
  assert.equal(decodeUrl('#f=t~abc%zz').focus, undefined);
  assert.equal(decodeUrl('#f=s~4~2~2~0.2').focus, undefined);
  assert.equal(decodeUrl('#f=s~400~0~0~8').focus, undefined);
  assert.equal(decodeUrl('#l=dk~f~10,dk~o~70').layers.length, 1);
  assert.equal(decodeUrl('#f=t~motor&o=0~1000000~1~1').overlay, undefined);
  assert.equal(decodeUrl('#cam=1000000,0,1,100').camera, undefined);
});

test('camera pan and an explicit exploratory population are reproducible', () => {
  const state = {...base, camera: [-82, 36, 38, 470, -15.5, 25, 70], scope: 'explore'};
  const next = decodeUrl(encodeUrl(state));
  assert.deepEqual(next.camera, state.camera);
  assert.equal(next.scope, state.scope);
  assert.equal(decodeUrl('#cam=1,2,3,450,0,0,Infinity').camera, undefined);
});
