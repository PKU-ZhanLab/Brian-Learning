import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packProject, readProject, restoreAssets, viewRecord, resolveView} from './project.js';
import {inspectImage, prepareImage, SPACE} from './localImage.js';
import {maskToNifti} from './export.js';
import {sphereMask} from './grid.js';

const registry = {atlases: [{id: 'dk', sha256: 'a'.repeat(64)}], byId: new Map([['dk', {byId: new Map([[23, {}]])}]])};
const state = {
  projectName: '左中央前回',
  focus: {type: 'region', atlasId: 'dk', regionId: 23},
  tab: 'papers',
  activeAtlas: 'dk',
  lang: 'zh',
  pins: [{atlasId: 'dk', regionId: 23}],
  theme: 'giverny',
  cursor: [-38.4, -20, 54],
  layout: 'both',
  glass: null,
  sampling: 'auto',
  convention: 'radio',
  layers: [{id: 'atlas:dk', kind: 'atlas', atlasId: 'dk', opacity: 0.8, visible: true, mode: 'fill'}],
  notes: {'r:dk:23': '原文第 4 表'},
  evidence: [],
  images: [],
  comparisons: [],
  views: [],
  registry,
};
const readImage = async (file, name, id, signal, derivation) =>
  inspectImage(await file.arrayBuffer(), name, id, derivation);

test('a project preserves private notes, decimal coordinates, multiple views and the original image once', async () => {
  const file = maskToNifti(sphereMask([-24, -4, -20], 12));
  const source = await readImage(file, 'local.nii', 'user-1');
  const declaration = {space: SPACE, confirmed: true, kind: 'labels', source: 'derived test mask'};
  const labels = prepareImage(source, file, declaration);
  const map = prepareImage(await readImage(file, 'map.nii', 'user-2'), file, {...declaration, kind: 'map'});
  const local = {
    ...state,
    images: [labels, map],
    layers: [...state.layers, {...map.layer, threshold: 0.031}],
    views: [{title: '文字', ...viewRecord(state)}],
    focus: {type: 'region', atlasId: 'user-1', regionId: 1},
  };
  const record = viewRecord(local);
  assert.ok(JSON.stringify(record).length < 1000);
  const blob = await packProject(local);
  assert.ok(blob.size < file.size + 10000);
  const project = await readProject(blob);
  const images = await restoreAssets(project, readImage);
  const view = resolveView(project.meta.view, images, registry);
  assert.equal(images.length, 2);
  assert.equal(images[0].sha256, source.sha256);
  assert.equal(images[0].file.size, file.size);
  assert.equal(view.layers[1].threshold, 0.031);
  assert.deepEqual(view.cursor, state.cursor);
  assert.deepEqual(view.focus, local.focus);
  assert.deepEqual(project.meta.notes, state.notes);
  assert.deepEqual(project.meta.views, local.views);
  assert.throws(() => resolveView(record, [], registry));
});
test('wrong, truncated and tampered files do not open', async () => {
  const blob = await packProject(state);
  await assert.rejects(readProject(new Blob(['invalid'])));
  await assert.rejects(readProject(blob.slice(0, -3)));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  bytes[bytes.length - 10] ^= 1;
  await assert.rejects(readProject(new Blob([bytes])));
  const file = maskToNifti(sphereMask([20, 0, 0], 6));
  const asset = prepareImage(await readImage(file, 'a.nii', 'user-1'), file, {
    space: SPACE,
    confirmed: true,
    kind: 'labels',
    source: 'test',
  });
  const full = new Uint8Array(await (await packProject({...state, images: [asset]})).arrayBuffer());
  full[full.length - 1] ^= 1;
  await assert.rejects(restoreAssets(await readProject(new Blob([full])), readImage), /checksum/);
});
test('restored source IDs must still exist and a forged confirmation cannot upgrade scanner coordinates', async () => {
  const file = maskToNifti(sphereMask([20, 0, 0], 6));
  const bytes = await file.arrayBuffer();
  new DataView(bytes).setInt16(254, 1, true);
  const candidate = await inspectImage(bytes, 'scanner.nii', 'user-1');
  assert.throws(() => prepareImage(candidate, file, {kind: 'labels', source: 'test', space: SPACE, confirmed: true}));
  assert.throws(() => resolveView({...viewRecord(state), hash: '#c=0,0,0&l=dk~f~85&a=dk&f=r~dk~300'}, [], registry));
});

test('saving during a lesson keeps the pre-lesson view, bookmarks and reading comparison', async () => {
  const project = {
    ...state,
    reading: ['p:1234', 'c:kanwisher1997'],
    bookmarks: ['k:hippocampus-l', 't:memory'],
    lesson: {origin: viewRecord(state)},
    cursor: [12, 22, 32],
    pins: [],
  };
  const {meta} = await readProject(await packProject(project));
  assert.deepEqual(meta.reading, project.reading);
  assert.deepEqual(meta.bookmarks, project.bookmarks);
  assert.deepEqual(resolveView(meta.view, [], registry).cursor, state.cursor);
  await assert.rejects(packProject({...project, reading: ['p:1', 'p:1']}));
});
