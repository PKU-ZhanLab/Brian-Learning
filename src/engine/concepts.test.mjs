import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {concepts} from '../data/concepts.js';
import {
  byCode,
  conceptRows,
  counterpart,
  filterRows,
  conceptLink,
  readConceptLink,
  matchConcepts,
  sourceKey,
  labelSide,
} from './concepts.js';

const registry = JSON.parse(readFileSync(new URL('../../public/data/v5/registry.json', import.meta.url)));
const labels = JSON.parse(gunzipSync(readFileSync(new URL('../../public/data/v5/labels.json.gz', import.meta.url))));
registry.byId = new Map(registry.atlases.map(atlas => [atlas.id, Object.assign(atlas, {regions: labels[atlas.id]})]));

test('the shipped bilingual glossary has unambiguous paths to real atlas labels', () => {
  assert.equal(byCode.size, concepts.length);
  for (const concept of concepts) {
    const rows = conceptRows(registry, concept);
    assert.ok(rows.length, concept.code);
    assert.equal(new Set(rows.map(row => row.atlas.id + '-' + row.region.id)).size, rows.length, concept.code);
    for (const related of (concept.related || '').split(' ').filter(Boolean)) assert.ok(byCode.has(related), related);
    for (const term of [concept.en, concept.zh, concept.code, ...concept.aliases]) {
      const result = matchConcepts(term);
      assert.equal(result.exact, true, term);
      assert.ok(result.matches.includes(concept), term);
      assert.equal(result.matches.length, term === 'SN' ? 2 : 1, term);
    }
    for (const relation of ['near', 'named'])
      for (const [id, keys] of Object.entries(concept[relation] || {})) {
        for (const name of keys.split(' ')) {
          const matches = rows.filter(
            row => row.atlas.id === id && row.relation === relation && sourceKey(row.atlas, row.region) === name,
          );
          assert.deepEqual(
            matches.map(row => labelSide(row.region)).sort(),
            ['L', 'R'],
            concept.code + ' ' + id + ' ' + name,
          );
          assert.equal(counterpart(matches[0].atlas, matches[0].region), matches[1].region);
        }
      }
    assert.ok(
      rows.every(row => row.atlas.doi && row.region.n && row.region.c.length === 3),
      concept.code,
    );
    if (['functional', 'broad'].includes(concept.kind))
      assert.ok(
        rows.every(row => row.relation === 'near'),
        concept.code,
      );
  }
});

test('prefrontal searches never infer masks from thalamic projections, PFcm or substrings', () => {
  for (const word of ['ＰＦＣ', 'p-f-c', '前额叶', '前额皮层', 'pre-frontal cortex']) {
    const {matches, exact} = matchConcepts(word);
    assert.ok(exact && matches.length === 1 && matches[0].code === 'PFC');
    const rows = conceptRows(registry, matches[0]);
    assert.ok(rows.some(r => r.region.src === 'L_9-46d_ROI'));
    assert.ok(rows.every(r => r.atlas.id !== 'thalamus' && !r.region.name.includes('PFcm')));
  }
  assert.equal(matchConcepts('PFcm').exact, false);
  assert.equal(matchConcepts('SN').matches.length, 2);
  assert.equal(matchConcepts('SN').matches[0].zh, '黑质');
  assert.equal(matchConcepts('SN').matches[1].zh, '显著性网络');
});

test('hemisphere syntax preserves explicit concept names and source laterality', () => {
  for (const [input, code, hemi] of [
    ['rACC', 'rACC', ''],
    ['R ACC', 'ACC', 'R'],
    ['LPFC', 'lPFC', ''],
    ['L PFC', 'PFC', 'L'],
    ['right dl-PFC', 'dlPFC', 'R'],
    ['dlPFC (L)', 'dlPFC', 'L'],
    ['右侧背外侧前额叶', 'dlPFC', 'R'],
    ['lh_FFA', 'FFA', 'L'],
    ['rIFG', 'IFG', 'R'],
  ]) {
    const result = matchConcepts(input);
    assert.equal(result.hemi, hemi, input);
    assert.equal(result.matches[0]?.code, code, input);
  }
  const acc = filterRows(conceptRows(registry, byCode.get('ACC')), 'aal3', 'L');
  assert.deepEqual(
    acc.map(x => x.region.name),
    ['ACC_sub_L', 'ACC_pre_L', 'ACC_sup_L'],
  );
  assert.equal(filterRows(conceptRows(registry, byCode.get('DMN')), 'yeo7', 'L').length, 0);
  for (const row of conceptRows(registry, byCode.get('SAL'))) assert.equal(row.relation, 'joint');
  for (const id of ['schaefer100-7', 'yeo7', 'brodmann']) {
    assert.equal(counterpart(registry.byId.get(id), labels[id][0]), null);
  }
});

test('concept sharing includes only public identifiers and rejects unavailable combinations', () => {
  const choice = {code: 'dlPFC', atlasId: 'hcp', hemi: 'L'};
  const link = conceptLink('https://example.org/app/?name=private#local=1', 'en', choice);
  assert.equal(link, 'https://example.org/app/?lang=en&concept=dlPFC&inAtlas=hcp&hemi=L');
  assert.deepEqual(readConceptLink(new URL(link).search, registry), choice);
  for (const query of [
    '?concept=something',
    '?concept=FFA&inAtlas=user-1',
    '?concept=DMN&inAtlas=yeo7&hemi=L',
    '?concept=PFC&hemi=B',
  ]) {
    assert.equal(readConceptLink(query, registry), null);
  }
});
