import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {lessons, stepCount} from '../data/lessons.js';
import {publications} from '../data/publications.js';
import {grade} from '../app/learning.js';
import {encodeUrl, decodeUrl} from '../app/url.js';
import {canPlace, validShelf, changeReading, matchText} from './reading.js';
import {checkRevision, updateFiles} from './drafts.js';
import {svgFigure, htmlReport, roiTable} from './figure.js';

const raw = file => readFileSync(new URL('../../public/data/v5/' + file, import.meta.url));
const books = JSON.parse(gunzipSync(raw('curated.json.gz')));
test('course steps and quiz targets resolve against the distributed bilingual atlases and original papers', () => {
  assert.equal(new Set(lessons.map(c => c.id)).size, 6);
  for (const c of lessons) {
    assert.equal(stepCount(c), 5);
    assert.ok(c.answers[c.right]);
    for (const pair of [c.title, c.topic, c.question, ...c.answers, c.why, c.pick.hint, ...c.steps.map(s => s.text)]) {
      assert.ok(pair[0] && pair[1]);
      assert.doesNotMatch(pair[1], /[\u4e00-\u9fff]/);
    }
    for (const target of [...c.steps, c.pick]) {
      if (target.source) {
        assert.ok(publications.some(r => r.id === target.source));
        continue;
      }
      const label = JSON.parse(raw('atlas/' + target.atlasId + '.labels.json')).find(row => row.id === target.regionId);
      assert.ok(label?.name && label.zh && label.n > 0, target.atlasId);
    }
  }
});
test('every quiz answer names the promised anatomical structure in both languages', () => {
  const labels = {
    movement: ['左中央前回', 'Left Precentral gyrus'],
    memory: ['右海马', 'Right Hippocampus'],
    face: ['右梭状回', 'Right Fusiform gyrus'],
    tract: ['左皮质脊髓束', 'Corticospinal tract L'],
    visual: ['视觉网络', 'Visual'],
    inhibition: ['左额下回盖部', 'Left Pars opercularis'],
  };
  for (const lesson of lessons) {
    const {atlasId, regionId} = lesson.pick;
    const label = JSON.parse(raw('atlas/' + atlasId + '.labels.json')).find(r => r.id === regionId);
    assert.deepEqual([label.zh, label.name], labels[lesson.id], lesson.id);
    if (lesson.id === 'inhibition') assert.equal(lesson.steps[2].regionId, regionId);
  }
});
test('teaching entries do not turn schematic spinal and cranial paths into template positions', () => {
  assert.deepEqual(books.structures['cn-vagus-l'].atlas, []);
  assert.deepEqual(books.structures['spinal-C1'].atlas, []);
  assert.deepEqual(books.structures['corticospinal-l'].atlas, [['jhu-tracts', 3]]);
  assert.deepEqual(books.structures['red-nucleus-r'].atlas, [['aal3', 166]]);
  assert.deepEqual(books.structures['lateral-ventricle-r'].atlas, [['ho-sub', 14]]);
  for (const k of Object.values(books.structures)) assert.ok(!k.path && !k.position);
});
test('an unanswered localization stays due, a corrected item starts a review interval', () => {
  const wrong = grade({}, 3, false, 1000);
  assert.equal(wrong.wrong, 3);
  assert.deepEqual(grade(wrong, 4, true, 1200), {step: 3});
  const correct = grade(wrong, 3, true, 1200);
  assert.equal(correct.due, 86401200);
  assert.equal(correct.wrong, null);
  assert.ok(grade(correct, 3, true, 1300).due > correct.due);
});
test('read-only records and unknown coordinates never acquire an automatic spatial link', () => {
  assert.equal(canPlace({space: 'M'}, 'reported'), true);
  assert.equal(canPlace({space: 'T'}, 'reported'), true);
  assert.equal(canPlace({space: 'U'}, 'reported'), false);
  assert.equal(canPlace({space: 'U'}, 'explore'), true);
  assert.equal(canPlace(publications[0], 'explore'), false);
});
test('public peak overlays round-trip independently of private reading choices', () => {
  const view = {
    cursor: [12, 0, 9],
    activeAtlas: 'dk',
    layers: [
      {id: 'atlas:dk', atlasId: 'dk', kind: 'atlas', visible: true, opacity: 1, mode: 'fill'},
      {kind: 'points', version: '12,31', id: 'points:paper', opacity: 1, visible: false},
    ],
    pins: [],
    focus: {type: 'studies', ids: [12, 31]},
    bookmarks: ['k:secret'],
    reading: ['c:secret'],
  };
  const hash = encodeUrl(view);
  assert.doesNotMatch(hash, /secret/);
  const back = decodeUrl(hash);
  assert.deepEqual(back.focus, view.focus);
  assert.equal(back.overlay.visible, false);
  for (const f of ['m~1~1', 'm~1', 'm~1~2~3~4', 'm~1~bad'])
    assert.equal(decodeUrl('#f=' + f).unavailableView, 'invalid');
});
test('saved records are bounded, typed and searchable, including older projects', () => {
  const three = ['p:2', 'c:some', 'e:source'];
  assert.equal(changeReading(three, 'p:4'), three);
  assert.deepEqual(changeReading(three, 'p:2'), three.slice(1));
  assert.ok(validShelf({}));
  assert.ok(validShelf({reading: three, bookmarks: ['k:cn-vagus-l', 't:motion', 'p:2']}));
  for (const bad of [
    {reading: ['p:5', 'p:5']},
    {reading: [...three, 'p:9']},
    {bookmarks: ['javascript:alert(1)']},
    {reading: 'no'},
    {bookmarks: [null]},
  ])
    assert.equal(validShelf(bad), false);
  assert.ok(matchText('Fusiform 1997', ['Left fusiform gyrus', 1997]));
  assert.ok(matchText('迷走神经', ['左迷走神经（X）']));
});
test('autosave stores unique byte arrays and deletes only the last reference', () => {
  const rows = [
    {id: 'x', hashes: ['aa', 'bb']},
    {id: 'y', hashes: ['bb']},
  ];
  assert.deepEqual(updateFiles(rows, 'x', ['aa', 'bb']), {insert: [], remove: []});
  assert.deepEqual(updateFiles(rows, 'x', ['cc']), {insert: ['cc'], remove: ['aa']});
  assert.deepEqual(updateFiles(rows, 'y'), {insert: [], remove: []});
  assert.deepEqual(updateFiles(rows, 'z', ['bb', 'cc']), {insert: ['cc'], remove: []});
});
test('a stale tab cannot overwrite a newer draft or recreate a deleted one', () => {
  const list = [{id: 'one', revision: 2}];
  assert.doesNotThrow(() => checkRevision(list, {id: 'one', revision: 2}));
  assert.throws(() => checkRevision(list, {id: 'one', revision: 1}), /conflict/);
  assert.throws(() => checkRevision([], {id: 'one', revision: 2}), /conflict/);
});
test('export treats user-provided titles and metadata as text', () => {
  const title = '<script>alert(0)</script>';
  const svg = svgFigure({
    images: [],
    title,
    labels: true,
    caption: 'a & b',
    width: 1200,
    transparent: true,
    ink: '#123abc',
  });
  assert.doesNotMatch(svg.body, /<script|<rect/);
  assert.match(svg.body, /&amp;/);
  const html = htmlReport({figure: svg, lang: 'zh', title, lines: [title], refs: [title], version: '5.1.0'});
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /Content-Security-Policy/);
  assert.throws(() => svgFigure({images: [], ink: 'red"'}), /invalid-ink/);
});
test('paper report preserves zero and unavailable as distinct results', () => {
  const data = {
    grid: {affine: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]},
    inputs: [{id: 'A'}, {id: 'B'}],
    pairs: [{i: 0, j: 1, sharedMm3: 0, dice: 0, jaccard: 0}],
  };
  assert.match(roiTable(data, false), /A ∩ B<\/td><td>0<\/td>/);
  data.pairs[0].sharedMm3 = null;
  assert.match(roiTable(data, true), /A ∩ B<\/td><td>—<\/td>/);
});
