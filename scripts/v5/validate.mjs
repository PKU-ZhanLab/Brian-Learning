// Validate the shipped bytes, not just the fixtures in the unit tests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {makeGrid, worldToIndex, resampleToRef, REF_SIZE} from '../../src/engine/grid.js';
import {spatialPopulation} from '../../src/engine/cohort.js';

const base = process.argv[2] || 'public';
const data = name => readFileSync(join(base, 'data', name));
const json = name => JSON.parse(data(name));
const raw = meta => {
  const bytes = data(meta.file);
  assert.equal(bytes.length, meta.bytes, meta.file);
  const content = gunzipSync(bytes);
  if (meta.sha256) assert.equal(createHash('sha256').update(content).digest('hex'), meta.sha256, meta.file);
  if (meta.rawBytes) assert.equal(content.length, meta.rawBytes, meta.file);
  return content;
};
const recent = JSON.parse(readFileSync('data-sources/v5/recent.json'));
assert.equal(new Set(recent.map(p => p.pmid)).size, 20);
assert.equal(recent.length, 20);
assert.equal(recent.flatMap(p => p.tables).length, 39);
assert.equal(recent.flatMap(p => p.tables.flatMap(t => t.points)).length, 668);
for (const p of recent) {
  assert.ok(p.year >= 2019 && p.year <= 2025 && /^PMC[0-9]+$/.test(p.pmcid) && p.license.startsWith('CC BY'));
  for (const t of p.tables) {
    assert.ok(t.id && new Set(t.points.map(row => row[0])).size === t.points.length);
    for (const [n, x, y, z] of t.points)
      assert.ok(
        n > 0 &&
          [x, y, z].every(Number.isInteger) &&
          x >= -90 &&
          x <= 90 &&
          y >= -126 &&
          y <= 90 &&
          z >= -72 &&
          z <= 108,
      );
  }
}
const packed = JSON.parse(gunzipSync(data('v5/labels.json.gz')));
const registry = json('v5/registry.json');
const declarations = JSON.parse(readFileSync('scripts/v5/atlas_meta.json'));
assert.equal(registry.atlases.length, 24);
assert.equal(Object.keys(packed).length, 24);
assert.equal(new Set(registry.atlases.map(a => a.id)).size, 24);
let labels = 0;
const losses = [];
for (const a of registry.atlases) {
  assert.equal(a.license, declarations[a.family || a.id].license, a.id + ' licence');
  assert.ok(a.cite && a.source && a.name.zh && a.name.en, a.id + ' attribution');
  assert.deepEqual(json(a.labels), packed[a.id], a.id + ' label list');
  assert.equal(packed[a.id].length, a.count);
  const b = raw(a);
  const values = a.dtype === 'uint16' ? new Uint16Array(b.buffer, b.byteOffset, b.length / 2) : b;
  const grid = makeGrid(a.shape, a.affine);
  assert.equal(values.length, grid.size);
  const counts = new Uint32Array(65536);
  for (let i = 0; i < grid.size; i++) counts[values[i]]++;
  const sampled = new Set(resampleToRef(grid, values));
  for (const r of packed[a.id]) {
    labels++;
    if (r.surfaceOnly) {
      assert.ok(
        a.id === 'hcp' && ['L_H_ROI', 'R_H_ROI'].includes(r.src) && r.n === 0 && r.mm3 === null && counts[r.id] === 0,
      );
      assert.ok(!sampled.has(r.id));
      continue;
    }
    assert.ok(r.id > 0 && r.name && r.zh && r.n > 0, a.id + ' #' + r.id);
    assert.equal(counts[r.id], r.n, a.id + ' #' + r.id + ' count');
    assert.equal(Math.round(grid.voxelVolume * r.n), r.mm3, a.id + ' #' + r.id + ' volume');
    assert.equal(values[worldToIndex(grid, ...r.c)], r.id, a.id + ' #' + r.id + ' anchor');
    if (!sampled.has(r.id)) losses.push(a.id + ':' + r.id);
    counts[r.id] = 0;
  }
  assert.equal(
    counts.slice(1).some(n => n > 0),
    false,
    a.id + ' unknown ids',
  );
}
assert.equal(labels, 2739);
const nVertices = registry.surfaces.left.vertices + registry.surfaces.right.vertices;
assert.equal(raw(registry.inflated).length, nVertices * 6);
assert.deepEqual(
  packed.hcp.filter(x => x.surfaceOnly).map(x => x.src),
  ['L_H_ROI', 'R_H_ROI'],
);
for (const [id, count] of [
  ['hcp', 360],
  ['dkt', 62],
  ['destrieux', 148],
]) {
  const atlas = registry.atlases.find(a => a.id === id);
  const v = raw(atlas.vertex),
    ids = new Uint16Array(v.buffer, v.byteOffset, v.length / 2);
  assert.equal(ids.length, nVertices);
  assert.equal(atlas.count, count);
  assert.deepEqual(
    [...new Set(ids)].sort((a, b) => a - b),
    Array.from({length: count + 1}, (_, i) => i),
  );
  ids.forEach((k, i) => {
    if (k) assert.equal(packed[id][k - 1].hemi, i < registry.surfaces.left.vertices ? 'L' : 'R');
  });
}
assert.deepEqual(losses, ['aal3:134']);
for (const t of Object.values(registry.template))
  assert.equal(
    raw(t).length,
    t.shape.reduce((a, b) => a * b),
  );
for (const s of Object.values(registry.surfaces).filter(x => x.file)) {
  const buffer = raw(s);
  const header = JSON.parse(buffer.subarray(4, 4 + buffer.readUInt32LE(0)));
  assert.equal(header.vertices, s.vertices);
  assert.equal(header.triangles, s.triangles);
}
const lit = json('v5/lit/index.json');
const file = name => raw(lit.files[name]);
const typed = (name, T) => {
  const bytes = file(name);
  return new T(bytes.buffer, bytes.byteOffset, bytes.length / T.BYTES_PER_ELEMENT);
};
const studies = JSON.parse(file('studies')),
  terms = JSON.parse(file('terms'));
const indices = typed('studyTerms', Uint16Array),
  offsets = typed('studyTermOffsets', Uint32Array);
const peakOffsets = typed('peakOffsets', Uint32Array);
assert.equal(file('peaks').length, 6 * lit.peaks);
assert.equal(peakOffsets.at(-1), lit.peaks);
assert.equal(offsets.at(-1), lit.studyTermPairs);
assert.equal(indices.length, lit.studyTermPairs);
assert.equal(terms.length, lit.terms);
for (const field of ['pmid', 'title', 'space', 'year', 'authors', 'doi'])
  assert.equal(studies[field].length, lit.studies, field);
for (let s = 0; s < lit.studies; s++) {
  assert.ok([0, 1, 2].includes(studies.space[s]));
  assert.ok(peakOffsets[s + 1] >= peakOffsets[s] && offsets[s + 1] >= offsets[s]);
  for (let k = offsets[s]; k < offsets[s + 1]; k++) assert.ok(indices[k] < lit.terms);
}
for (const include of [false, true]) {
  const population = spatialPopulation(studies, offsets, indices, terms.length, include);
  assert.equal(population.size, include ? 14371 : 12539);
  if (include) terms.forEach((term, n) => assert.equal(population.frequencies[n], term.n, term.t));
}
const curated = JSON.parse(gunzipSync(data('v5/curated.json.gz')));
assert.equal(Object.keys(curated.structures).length, 188);
const citations = JSON.parse(readFileSync('data-sources/v5/citations.json'));
assert.equal(citations.source, 'Europe PMC');
assert.match(citations.date, /^\d{4}-\d{2}-\d{2}$/);
assert.equal(curated.citationDate, citations.date);
const expected = new Set([
  ...studies.pmid.map(String),
  ...Object.values(curated.references)
    .map(r => String(r.pmid))
    .filter(Boolean),
]);
assert.equal(Object.keys(citations.counts).length, expected.size);
for (const id of expected)
  assert.ok(Number.isSafeInteger(citations.counts[id]) && citations.counts[id] >= 0, 'Missing citation count ' + id);
for (const [source, match] of Object.entries(citations.matchedByDoi)) {
  assert.equal(studies.doi[studies.pmid.indexOf(+source)], match.doi);
  assert.ok(!expected.has(String(match.pmid)));
}
for (const r of Object.values(curated.references)) assert.equal(r.cited, citations.counts[r.pmid] ?? null);
const reading = JSON.parse(readFileSync('data-sources/v5/reading.json'));
assert.equal(curated.papers.filter(p => !p.id.startsWith('pm')).length, 115);
assert.equal(curated.papers.length, 115 + reading.articles.length);
assert.equal(new Set(curated.papers.map(p => p.id)).size, curated.papers.length);
assert.deepEqual(curated.guides, reading.guides);
assert.equal(reading.articles.length, 30);
assert.equal(reading.guides.length, 12);
assert.equal(new Set(curated.guides.map(g => g.id)).size, curated.guides.length);
const linked = new Set();
for (const g of curated.guides) {
  for (const id of g.structures) assert.ok(curated.structures[id], id);
  if (g.target) assert.ok(g.structures.includes(g.target) && curated.structures[g.target].atlas.length, g.id);
  assert.ok(g.readings.length >= 3 && new Set(g.readings).size === g.readings.length);
  for (const ref of g.readings) {
    assert.ok(
      curated.papers.some(p => p.id === ref),
      ref,
    );
    linked.add(ref);
  }
}
for (const r of reading.articles) {
  const key = 'pm' + r.pmid,
    p = curated.papers.find(row => row.id === key);
  assert.match(r.pmid, /^[1-9]\d+$/);
  assert.match(r.doi, /^10\.\d+\//);
  assert.equal(r.review, r.type.en === 'Review', key);
  assert.ok(linked.has(key) && p.regions.every(x => !x.direct && x.relation === 'reading'), key);
  assert.ok(p.modalities.every(m => curated.modalities[m]) && p.topics.every(t => curated.topics[t]), key);
  assert.ok(p.limits.zh && p.limits.en && p.population.zh && p.population.en, key);
  for (const field of ['doi', 'title', 'pmid', 'authors', 'year', 'summary'])
    assert.deepEqual(curated.references[key][field], r[field], key);
}
assert.equal(Object.values(curated.structures).filter(s => s.atlas.length).length, 98);
for (const [id, ref] of Object.entries(curated.references)) {
  assert.ok(ref.summary.en && ref.summary.zh, id);
  assert.doesNotMatch(ref.summary.en, /[\u4e00-\u9fff]/, id);
}
const matches = new Set();
for (const item of Object.values(curated.structures)) {
  for (const field of ['anatomy', 'function', 'cognition', 'clinical']) {
    assert.ok(item.notes[field].zh && item.notes[field].en, item.name.en + ' ' + field);
    assert.ok(!/[\u4e00-\u9fa5]/.test(item.notes[field].en), item.name.en);
  }
  for (const ref of item.references) assert.ok(curated.references[ref], ref);
  for (const [a, n] of item.atlas) {
    const key = a + ':' + n;
    assert.ok(!matches.has(key), 'Ambiguous reading link ' + key);
    matches.add(key);
  }
  for (const [id, n] of item.atlas)
    assert.ok(
      packed[id].some(r => r.id === n),
      id + ' #' + n,
    );
  for (const claim of item.evidence) assert.ok(curated.references[claim.ref], claim.ref);
}
for (const item of curated.papers) {
  assert.ok(curated.references[item.ref], item.ref);
  for (const region of item.regions) assert.ok(curated.structures[region.structure], region.structure);
}
console.log(
  JSON.stringify({
    atlases: registry.atlases.length,
    labels,
    emptyAt2mm: losses,
    referenceVoxels: REF_SIZE,
    papers: lit.studies,
    peaks: lit.peaks,
    terms: terms.length,
    spaces: lit.spaces,
    curated: curated.papers.length,
    structures: Object.keys(curated.structures).length,
    atlasMatches: matches.size,
  }),
);
