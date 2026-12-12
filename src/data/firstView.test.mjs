import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {atOpening, openingLabel, regionSummary} from './firstView.js';
import {makeGrid, refIndex, worldToIndex, resampleToRef} from '../engine/grid.js';
import {associationZ} from '../engine/stats.js';
import {expandSummary} from '../engine/decode.js';
import {makeFrame, renderSlice} from '../stage/sliceRender.js';
import {fetchBytes} from './fetch.js';
import {digest} from './integrity.js';

const base = new URL('../../public/data/', import.meta.url);
const raw = file => gunzipSync(readFileSync(new URL(file, base)));
const registry = JSON.parse(readFileSync(new URL('v5/registry.json', base)));
const labels = JSON.parse(raw('v5/labels.json.gz'));
const anchor = labels.dk.find(row => row.id === 23).c;
const volume = a => {
  const bytes = raw(a.file);
  return a.dtype === 'uint16' ? new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2) : bytes;
};

test('opening planes and full T1 draw identical pixels in both conventions at different scales', () => {
  const t = registry.template.t1;
  const grid = makeGrid(t.shape, t.affine);
  const full = raw(t.file),
    fast = raw('v5/template/t1-1mm-opening.bin.gz');
  const tone = Uint8Array.from({length: 768}, (_, i) => Math.floor(i / 3));
  assert.equal(atOpening(anchor), true);
  assert.equal(atOpening([anchor[0] + 0.1, ...anchor.slice(1)]), false);
  for (const view of ['sagittal', 'coronal', 'axial'])
    for (const mode of ['neuro', 'radio'])
      for (const scale of [0.83, 2]) {
        const frame = makeFrame(view, anchor, scale, mode);
        const draw = data => {
          const result = new Uint32Array(frame.W * frame.H);
          renderSlice(result, frame, [{type: 'template', grid, data, tone}], null);
          return result;
        };
        const expected = draw(full);
        assert.ok(expected.some(n => n !== 0));
        assert.deepEqual(draw(fast), expected);
      }
});
test('opening concordance covers every atlas at its native resolution', () => {
  for (const a of registry.atlases) {
    const index = worldToIndex(makeGrid(a.shape, a.affine), ...anchor);
    assert.equal(openingLabel(a), volume(a)[index] || 0, a.id);
    assert.equal(openingLabel({...a, sha256: 'different'}), undefined);
  }
});
test('default regional summaries match a direct study-by-study query including ties and term limits', () => {
  const files = JSON.parse(readFileSync(new URL('v5/lit/index.json', base))).files;
  const typed = (name, T) => {
    const data = raw(files[name].file);
    return new T(data.buffer, data.byteOffset, data.length / T.BYTES_PER_ELEMENT);
  };
  const terms = JSON.parse(raw(files.terms.file)),
    studies = JSON.parse(raw(files.studies.file));
  const coords = typed('peaks', Int16Array),
    po = typed('peakOffsets', Uint32Array),
    st = typed('studyTerms', Uint16Array),
    so = typed('studyTermOffsets', Uint32Array);
  for (const [id, value] of [
    ['dk', 23],
    ['hcp', 198],
    ['aal3', 128],
    ['ho-sub', 10],
    ['yeo7', 3],
  ]) {
    const a = registry.atlases.find(a => a.id === id);
    const data = resampleToRef(makeGrid(a.shape, a.affine), volume(a));
    const all = new Uint32Array(terms.length),
      hits = new Uint32Array(terms.length);
    let inside = 0,
      total = 0;
    for (let s = 0; s < studies.space.length; s++) {
      if (studies.space[s] !== 0 && studies.space[s] !== 1) continue;
      total++;
      let present = false;
      for (let i = po[s]; i < po[s + 1]; i++) {
        const p = i * 3;
        if (data[refIndex(coords[p] / 10, coords[p + 1] / 10, coords[p + 2] / 10)] === value) {
          present = true;
          break;
        }
      }
      if (present) inside++;
      for (let j = so[s]; j < so[s + 1]; j++) {
        all[st[j]]++;
        if (present) hits[st[j]]++;
      }
    }
    const counters = {};
    const expected = terms
      .flatMap(({k, t}, i) => {
        const z = associationZ(hits[i], inside, all[i], total);
        if (z < 1.5 || hits[i] < 3 || all[i] < 20 || k === 'other') return [];
        return [
          {
            term: t,
            kind: k,
            n: hits[i],
            total: all[i],
            here: hits[i] / inside,
            elsewhere: (all[i] - hits[i]) / (total - inside),
            z,
          },
        ];
      })
      .sort((a, b) => b.z - a.z)
      .filter(r => (counters[r.kind] = (counters[r.kind] || 0) + 1) <= 40);
    assert.equal(total, 12539);
    const row = JSON.parse(raw('v5/start/' + id + '.json.gz'))[value];
    assert.deepEqual(expandSummary(row, total), {studies: inside, terms: expected}, id);
  }
});
test('custom regions, alternate cohorts and drawn masks cannot use the published summaries', () => {
  const roi = {type: 'region', atlas: registry.atlases[0], region: {id: 23}, sampledCount: 1732};
  assert.equal(regionSummary(roi, 'explore'), null);
  assert.equal(regionSummary({...roi, atlas: {...roi.atlas, custom: true}}, 'reported'), null);
  assert.equal(regionSummary({...roi, type: 'sphere'}, 'reported'), null);
  assert.equal(regionSummary({...roi, sampledCount: 0}, 'reported'), null);
});
test('a damaged persistent cache entry falls back to network and writes back a verified copy', async t => {
  const payload = Uint8Array.of(7, 8, 9),
    sha256 = await digest(payload);
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  const oldFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = oldFetch;
    if (saved) Object.defineProperty(globalThis, 'caches', saved);
    else delete globalThis.caches;
  });
  let entry = new Response(Uint8Array.of(9), {headers: {'x-neuroatlas-sha256': sha256}}),
    calls = 0;
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      open: async () => ({
        match: async () => entry.clone(),
        put: async (_, v) => {
          entry = v;
        },
      }),
    },
  });
  globalThis.fetch = async () => {
    calls++;
    return new Response(payload);
  };
  for (let n = 0; n < 2; n++) assert.deepEqual(await fetchBytes('dummy.bin', {sha256}), payload);
  assert.equal(calls, 1);
});
