import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {
  indexFunctions,
  functions,
  countFunctions,
  functionBit,
  compareStudies,
  titleRelevance,
  eraMatches,
  studyTag,
} from './paperFilters.js';
import {readingRows, matchesReading, findGuides, isSynthesis} from './reading.js';
import {decodeUrl, encodeUrl} from '../app/url.js';
import {resolveView, viewRecord} from './project.js';
const read = f =>
  JSON.parse(gunzipSync(readFileSync(new URL('../../public/data/v5/' + f + '.json.gz', import.meta.url))));
const db = read('curated');
db.papersByStructure = new Map();
for (const paper of db.papers)
  for (const region of paper.regions) {
    const rows = db.papersByStructure.get(region.structure) || [];
    rows.push({paper, region});
    db.papersByStructure.set(region.structure, rows);
  }
test('a topic uses real Neurosynth terms and counts a study once despite multiple matching words and peaks', () => {
  const terms = new Set(read('lit/terms').map(r => r.t));
  assert.ok(functions.length <= 31);
  for (const [, , label, words] of functions) for (const term of words) assert.ok(terms.has(term), label + ' ' + term);
  const cues = ['working memory', 'memory wm', 'attentional', 'faces', 'memory', 'attention'];
  const tags = indexFunctions({
    termIndex: new Map(cues.map((key, n) => [key, n])),
    terms: cues,
    studyCount: 4,
    termOffsetsByStudy: [0, 3, 4, 6, 6],
    termsByStudy: [0, 1, 2, 3, 4, 5],
  });
  assert.equal(tags[0], functionBit('working') | functionBit('attention'));
  assert.deepEqual(countFunctions(tags, [20, 0, 1, 6]), {working: 1, attention: 2, memory: 1});
  assert.equal(functionBit('invalid'), 0);
});
test('thematic ranking uses title matches, citation order stays separate, and missing differs from zero', () => {
  const meta = {pmid: [11, 12, 13, 14, 15], year: [2015, 2017, 2009, 1999, 2018]};
  const counts = {11: 1400, 12: 788, 13: 2, 14: 0},
    hits = [1, 2, 1, 5, 4];
  const ids = [0, 1, 2, 3, 4];
  const ranks = titleRelevance(
    ['Cerebellum', 'Working-memory capacity', 'Superior frontal gyrus in working memory', 'Face', 'Surface memory'],
    ids,
    ['working memory'],
    'Right Superior frontal gyrus',
  );
  assert.deepEqual([...ranks.values()], [0, 2, 3, 0, 0]);
  assert.equal(titleRelevance(['Surface tension'], [0], ['face']).get(0), 0);
  const order = sort => [...ids].sort((a, b) => compareStudies(a, b, sort, meta, counts, hits, ranks));
  assert.deepEqual(order('relevant'), [2, 1, 0, 3, 4]);
  assert.deepEqual(order('citations'), [0, 1, 2, 3, 4]);
  assert.deepEqual(order('peaks'), [3, 4, 1, 0, 2]);
  assert.deepEqual(order('year'), [4, 1, 0, 2, 3]);
  assert.deepEqual(order('oldest'), [3, 2, 0, 1, 4]);
  for (const [year, era] of [
    [1999, 'early'],
    [2000, '2000s'],
    [2009, '2000s'],
    [2010, 'late'],
  ])
    assert.deepEqual(
      ['early', '2000s', 'late'].filter(e => eraMatches(year, e)),
      [era],
    );
});
test('bilingual guides lead back to existing sources without inheriting the opposite side as direct evidence', () => {
  for (const q of ['面孔 综述', '面孔综述', 'face review']) assert.equal(findGuides(db, q)[0].id, 'faces');
  assert.ok(findGuides(db, 'HCP').some(g => g.id === 'parcellation'));
  for (const q of ['PMID: 28715955', 'https://doi.org/10.1146/annurev-vision-102016-061214', '面孔综述'])
    assert.ok(db.papers.some(p => p.id === 'pm28715955' && matchesReading(db, p, q)));
  const {rows} = readingRows(db, [{id: 'superior-frontal-r', share: 1, direct: true}]);
  assert.equal(rows.find(r => r.paper.id === 'dubois2006').opposite, true);
  assert.ok(rows.some(r => studyTag(r.paper, 'working') && isSynthesis(r.paper)));
  const left = readingRows(db, [{id: 'superior-frontal-l', share: 1, direct: true}]).rows;
  assert.equal(left.find(r => r.paper.id === 'dubois2006').opposite, false);
  const both = readingRows(db, [{id: 'fusiform-l'}, {id: 'fusiform-r'}]);
  assert.equal(new Set(both.rows.map(r => r.paper.id)).size, both.rows.length);
  assert.equal(both.rows[0].paper.id, 'pm28715955');
  assert.deepEqual(db.papers.find(p => p.id === 'pm27437579').regions, []);
});
test('share and project preserve only reproducible reading filters and view options', () => {
  const filters = {topic: 'working', sort: 'citations', era: '2000s'};
  const state = {
    layout: 'both',
    layers: [],
    cursor: [10, 30, 44],
    activeAtlas: 'dk',
    pins: [],
    tab: 'papers',
    focus: {type: 'region', atlasId: 'dk', regionId: 61},
    paperFilters: {...filters, query: 'private-draft'},
    spread: true,
    cerebellum: false,
  };
  const hash = encodeUrl(state);
  assert.doesNotMatch(hash, /private-draft/);
  const record = viewRecord(state);
  const reg = {byId: new Map([['dk', {byId: new Map([[61, {}]])}]])};
  for (const restored of [decodeUrl(hash), resolveView(record, [], reg)]) {
    assert.deepEqual(restored.paperFilters, filters);
    assert.equal(restored.spread, true);
    assert.equal(restored.cerebellum, false);
    assert.deepEqual(restored.cursor, state.cursor);
  }
  assert.ok(!decodeUrl('#papers=unknown~relevant~').paperFilters);
  assert.ok(!decodeUrl('#f=t~motor&papers=working~peaks~').paperFilters);
  assert.doesNotMatch(
    encodeUrl({...state, spread: false, cerebellum: null, paperFilters: null}),
    /cb=|medial=|papers=/,
  );
});
