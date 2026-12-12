// Rebuild the small first-view assets from the versioned public inputs.
// No access to the network, article text or private project data is needed.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {rankTerms, expandSummary} from '../../src/engine/decode.js';
import {spatialPopulation} from '../../src/engine/cohort.js';
import {makeGrid, resampleToRef, refIndex, worldToIndex} from '../../src/engine/grid.js';
import {decodeShells, shellNames} from '../../src/data/startMesh.js';

const verify = process.argv.includes('--check');
const root = join(process.argv[3] || 'public', 'data');
const read = file => readFileSync(join(root, file));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const raw = file => gunzipSync(read(file));
const registry = JSON.parse(read('v5/registry.json'));
const literature = JSON.parse(read('v5/lit/index.json'));
const readLit = (key, Type) => {
  const bytes = raw(literature.files[key].file);
  return Type ? new Type(bytes.buffer, bytes.byteOffset, bytes.length / Type.BYTES_PER_ELEMENT) : JSON.parse(bytes);
};
if (!verify) mkdirSync(join(root, 'v5/start'), {recursive: true});
const pack = (file, bytes) => {
  if (verify) assert.deepEqual(raw(file), Buffer.from(bytes), file);
  else writeFileSync(join(root, file), gzipSync(bytes, {level: 9}));
  return {file, sha256: hash(bytes)};
};
const fast = {};

// Delta coding preserves every source float and vertex index.
const stream = [],
  original = [];
function delta(n) {
  let u = (n << 1) ^ (n >> 31);
  while (u >= 128) {
    stream.push((u & 127) | 128);
    u >>>= 7;
  }
  stream.push(u);
}
for (const name of shellNames) {
  const meta = registry.surfaces[name],
    bytes = raw(meta.file);
  const offset = 4 + bytes.readUInt32LE(0);
  const header = JSON.parse(bytes.subarray(4, offset));
  assert.equal(header.indexType, 'uint16');
  const positions = new Float32Array(bytes.buffer, bytes.byteOffset + offset, meta.vertices * 3);
  const indices = new Uint16Array(bytes.buffer, bytes.byteOffset + offset + positions.byteLength, meta.triangles * 3);
  const cortex = header.cortexMask ? new Uint8Array(bytes.subarray(-meta.vertices)) : null;
  original.push({positions, indices, cortex, vertices: meta.vertices, triangles: meta.triangles});
  for (let axis = 0; axis < 3; axis++) {
    let prev = 0;
    for (let i = axis; i < positions.length; i += 3) {
      const next = Math.round(positions[i] * 1000);
      delta(next - prev);
      prev = next;
    }
  }
  let first = 0;
  for (let i = 0; i < indices.length; i += 3) {
    delta(indices[i] - first);
    first = indices[i];
    delta(indices[i + 1] - first);
    delta(indices[i + 2] - first);
  }
  if (cortex) for (const v of cortex) stream.push(v);
}
const bytes = Buffer.from(stream);
assert.deepEqual(decodeShells(bytes, registry.surfaces), original);
fast.mesh = pack('v5/start/shells.bin.gz', bytes);

// Only the three planes through the initial DK anchor are needed at boot.
const labels = JSON.parse(raw('v5/labels.json.gz'));
const anchor = labels.dk.find(r => r.src === 'precentral' && r.hemi === 'L').c;
const t1 = registry.template.t1;
const [X, Y, Z] = t1.shape;
const data = raw(t1.file),
  sparse = Buffer.alloc(data.length);
const id = worldToIndex(makeGrid(t1.shape, t1.affine), ...anchor);
const ix = id % X,
  iy = Math.floor(id / X) % Y,
  iz = Math.floor(id / (X * Y));
for (let z = 0, n = 0; z < Z; z++)
  for (let y = 0; y < Y; y++)
    for (let x = 0; x < X; x++, n++) {
      if (x === ix || y === iy || z === iz) sparse[n] = data[n];
    }
fast.opening = {...pack('v5/template/t1-1mm-opening.bin.gz', sparse), anchor, source: t1.sha256};

// Group by region once per atlas. A study contributes at most once per
// region even when it reports multiple peaks in that region.
const studies = readLit('studies'),
  terms = readLit('terms');
const peaks = readLit('peaks', Int16Array),
  po = readLit('peakOffsets', Uint32Array);
const st = readLit('studyTerms', Uint16Array),
  offsets = readLit('studyTermOffsets', Uint32Array);
const cohort = spatialPopulation(studies, offsets, st, terms.length, false);
const voxel = Int32Array.from({length: peaks.length / 3}, (_, k) =>
  refIndex(peaks[k * 3] / 10, peaks[k * 3 + 1] / 10, peaks[k * 3 + 2] / 10),
);
fast.litHash = hash(read('v5/lit/index.json'));
fast.size = cohort.size;
fast.atlases = {};
fast.point = {};
for (const a of registry.atlases) {
  const bytes = raw(a.file);
  const data = a.dtype === 'uint16' ? new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2) : bytes;
  const grid = makeGrid(a.shape, a.affine);
  fast.point[a.id] = data[worldToIndex(grid, ...anchor)] || 0;
  const ref = resampleToRef(grid, data);
  const ids = labels[a.id].map(r => r.id);
  const max = Math.max(...ids);
  const matches = new Uint32Array(max + 1);
  const counts = Array.from({length: max + 1}, () => new Uint32Array(terms.length));
  const last = new Int32Array(max + 1).fill(-1);
  for (let s = 0; s < cohort.eligible.length; s++) {
    if (!cohort.eligible[s]) continue;
    for (let k = po[s]; k < po[s + 1]; k++) {
      const id = ref[voxel[k]];
      if (!id || last[id] === s) continue;
      last[id] = s;
      matches[id]++;
      for (let i = offsets[s]; i < offsets[s + 1]; i++) counts[id][st[i]]++;
    }
  }
  const rows = {};
  for (const id of ids) {
    const n = matches[id],
      ranked = rankTerms(n, counts[id], terms, cohort);
    const compact = [n, ranked.map(r => [r.term, r.kind, r.n, r.total])];
    assert.deepEqual(expandSummary(compact, cohort.size), {studies: n, terms: ranked});
    rows[id] = compact;
  }
  fast.atlases[a.id] = {...pack('v5/start/' + a.id + '.json.gz', Buffer.from(JSON.stringify(rows))), source: a.sha256};
}
const manifest = 'data-sources/v5/first-view.json';
if (verify) assert.deepEqual(JSON.parse(readFileSync(manifest)), fast);
else writeFileSync(manifest, JSON.stringify(fast, null, 2) + '\n');
console.log(
  'First view verified:',
  registry.atlases.length,
  'atlases,',
  fast.size,
  'eligible studies, compressed mesh / T1 planes / DK bytes',
  ...[fast.mesh, fast.opening, fast.atlases.dk].map(m => read(m.file).length),
);
