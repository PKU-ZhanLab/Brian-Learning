// A small, checksummed UTF-8 manifest and unmodified file bytes. Never put
// image buffers into JSON, URL state, localStorage, or a saved view.
import {encodeUrl, decodeUrl, checkView} from '../app/url.js';
import {validShelf} from './reading.js';
import {digest} from '../data/integrity.js';
import {imageSize, MAX_IMAGES, MAX_LOCAL_BYTES, prepareImage} from './localImage.js';
import {MAX_IMAGE_BYTES} from './nifti.js';

const MAGIC = 'NATLAS5\n';
const HEADER = 8 + 4 + 64;
const MAX_META = 8 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', {fatal: true});
const encoder = new TextEncoder();
const isHash = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
const isText = s => typeof s === 'string' && s.length < 100000;
const isRecord = v => v && typeof v === 'object' && !Array.isArray(v);
const validNumber = v => Number.isFinite(v) && v >= 0;
const ensure = (condition, code = 'invalid-project') => {
  if (!condition) throw new Error(code);
};

export function viewRecord(state) {
  const maps = state.layers.flatMap((l, i) =>
    l.id.startsWith('map:user-')
      ? [
          {
            index: state.layers.slice(0, i).filter(x => x.kind === 'atlas' || x.id.startsWith('map:user-')).length,
            id: l.id,
            threshold: l.threshold,
            opacity: l.opacity,
            visible: l.visible,
          },
        ]
      : [],
  );
  return {hash: encodeUrl(state, {project: true}), maps};
}

function stagedRegistry(images, registry) {
  const byId = new Map([...registry.byId].filter(([id]) => !id.startsWith('user-')));
  for (const {atlas} of images) if (atlas) byId.set(atlas.id, atlas);
  return {byId};
}

export function resolveView(record, images, registry) {
  ensure(isRecord(record) && typeof record.hash === 'string' && record.hash.startsWith('#c='));
  const view = decodeUrl(record.hash, {project: true});
  ensure(view.layers && view.activeAtlas && view.cursor && !view.unavailableView);
  ensure(!checkView(view, stagedRegistry(images, registry)), 'source-mismatch');
  ensure(Array.isArray(record.maps) && record.maps.length <= images.length);
  for (const {index, id, threshold, opacity, visible} of record.maps) {
    const layer = images.find(image => image.layer?.id === id)?.layer;
    ensure(
      layer &&
        !view.layers.some(l => l.id === id) &&
        Number.isInteger(index) &&
        index >= 0 &&
        index <= view.layers.length,
    );
    ensure(
      validNumber(opacity) &&
        opacity <= 1 &&
        validNumber(threshold) &&
        threshold <= layer.max &&
        typeof visible === 'boolean',
    );
    view.layers.splice(index, 0, {...layer, threshold, opacity, visible});
  }
  // Round-trip the serializable portion. A truncated pin or invalid focus
  // must fail the import rather than turning into an unrelated default view.
  ensure(encodeUrl({...view, pins: view.pins || [], layout: view.layout || 'both'}, {project: true}) === record.hash);
  return view;
}

function checkManifest(m) {
  ensure(m?.schema === 'neuroatlas-project/5.0' && isText(m.name) && isRecord(m.view));
  ensure(validShelf(m));
  ensure(Array.isArray(m.views) && m.views.length <= 200 && m.views.every(v => isRecord(v) && isText(v.title)));
  ensure(isRecord(m.notes) && Object.values(m.notes).every(isText));
  ensure(
    Array.isArray(m.evidence) &&
      m.evidence.length <= 2000 &&
      m.evidence.every(
        row =>
          isRecord(row) && ['key', 'title', 'source', 'location', 'finding', 'method'].every(key => isText(row[key])),
      ),
  );
  ensure(Array.isArray(m.comparisons) && m.comparisons.length <= 1000);
  ensure(Array.isArray(m.assets) && m.assets.length <= MAX_IMAGES && isRecord(m.fingerprints));
  ensure(Array.isArray(m.files) && m.files.length <= m.assets.length);
  ensure(
    m.files.every(({sha256, size}) => isHash(sha256) && Number.isInteger(size) && size > 0 && size <= MAX_IMAGE_BYTES),
  );
  ensure(
    m.assets.every(
      (d, i) =>
        d.id === 'user-' + (i + 1) &&
        isText(d.name) &&
        isHash(d.sha256) &&
        d.declaration?.confirmed === true &&
        (!d.derivation ||
          (d.declaration.kind === 'labels' &&
            ['positive', 'negative', 'both'].includes(d.derivation.tail) &&
            d.derivation.threshold > 0 &&
            Number.isFinite(d.derivation.threshold))),
    ),
  );
  for (const row of m.comparisons) {
    ensure(
      row.schema === 'neuroatlas.overlap/1' &&
        Number.isFinite(Date.parse(row.date)) &&
        ['auto', '1', '2'].includes(row.sampling) &&
        Array.isArray(row.grid?.affine) &&
        row.grid.affine.length === 16 &&
        row.grid.affine.every(Number.isFinite),
    );
    ensure(
      Array.isArray(row.pins) &&
        Array.isArray(row.inputs) &&
        row.inputs.length === row.pins.length &&
        row.inputs.length >= 2 &&
        row.inputs.length <= 8 &&
        row.inputs.every(r => isText(r.name) && isText(r.zh) && isText(r.key) && isText(r.id)),
    );
    ensure(
      row.pins.every(
        pin =>
          isRecord(pin) &&
          (pin.type === 'sphere'
            ? Array.isArray(pin.center) &&
              pin.center.length === 3 &&
              pin.center.every(n => Number.isFinite(n) && Math.abs(n) <= 130) &&
              Number.isFinite(pin.radius) &&
              pin.radius >= 2 &&
              pin.radius <= 40
            : (!pin.type || pin.type === 'region') &&
              typeof pin.atlasId === 'string' &&
              Number.isInteger(pin.regionId)),
      ),
    );
    ensure(Array.isArray(row.pairs) && row.pairs.length === (row.pins.length * (row.pins.length - 1)) / 2);
    for (const p of row.pairs) {
      ensure(Number.isInteger(p.i) && Number.isInteger(p.j) && p.i >= 0 && p.j > p.i && p.j < row.inputs.length);
      ensure([p.dice, p.jaccard].every(n => n === null || (validNumber(n) && n <= 1)));
      ensure(p.sharedMm3 === null || validNumber(p.sharedMm3));
    }
  }
}

export async function projectParts(state) {
  const files = new Map();
  const assets = state.images.map(({id, name, file, sha256, declaration, derivation}) => {
    files.set(sha256, file);
    return {id, name, sha256, declaration, derivation};
  });
  const meta = {
    schema: 'neuroatlas-project/5.0',
    name: state.projectName || 'NeuroAtlas',
    date: new Date().toISOString(),
    theme: state.theme,
    // A guided exercise temporarily changes the view. Keep the work that
    // preceded it recoverable, including local layers and comparison pins.
    view: state.lesson?.origin || viewRecord(state),
    views: state.views,
    notes: state.notes,
    evidence: state.evidence,
    reading: state.reading || [],
    bookmarks: state.bookmarks || [],
    comparisons: state.comparisons,
    assets,
    fingerprints: Object.fromEntries(state.registry.atlases.filter(a => !a.custom).map(a => [a.id, a.sha256])),
    files: [...files].map(([sha256, file]) => ({sha256, size: file.size})),
  };
  checkManifest(meta);
  resolveView(meta.view, state.images, state.registry);
  const bytes = encoder.encode(JSON.stringify(meta));
  ensure(bytes.length <= MAX_META, 'too-large');
  const header = new Uint8Array(HEADER);
  header.set(encoder.encode(MAGIC));
  new DataView(header.buffer).setUint32(8, bytes.length, true);
  header.set(encoder.encode(await digest(bytes)), 12);
  return {meta, prefix: new Blob([header, bytes]), files};
}

export async function packProject(state) {
  const {prefix, files} = await projectParts(state);
  return new Blob([prefix, ...files.values()], {type: 'application/octet-stream'});
}

export async function readProject(blob) {
  ensure(blob.size >= HEADER && blob.size <= MAX_LOCAL_BYTES + HEADER + MAX_META);
  const header = new Uint8Array(await blob.slice(0, HEADER).arrayBuffer());
  ensure(decoder.decode(header.subarray(0, 8)) === MAGIC);
  const length = new DataView(header.buffer).getUint32(8, true);
  ensure(length && length <= MAX_META && length + HEADER <= blob.size);
  const manifest = await blob.slice(HEADER, HEADER + length).arrayBuffer();
  ensure((await digest(manifest)) === decoder.decode(header.subarray(12)), 'checksum');
  const meta = JSON.parse(decoder.decode(manifest));
  checkManifest(meta);
  let offset = HEADER + length;
  const files = new Map();
  for (const {sha256, size} of meta.files) {
    ensure(!files.has(sha256) && size + offset <= blob.size);
    files.set(sha256, blob.slice(offset, offset + size));
    offset += size;
  }
  ensure(offset === blob.size && meta.assets.every(d => files.has(d.sha256)));
  return {meta, files};
}

export async function restoreAssets({meta, files}, inspect, signal) {
  const images = [];
  let total = 0;
  for (const d of meta.assets) {
    signal?.throwIfAborted();
    const file = files.get(d.sha256);
    const candidate = await inspect(file, d.name, d.id, signal, d.derivation);
    ensure(candidate.sha256 === d.sha256, 'checksum');
    const image = prepareImage(candidate, file, d.declaration);
    total += imageSize(image);
    ensure(total <= MAX_LOCAL_BYTES, 'too-large');
    images.push(image);
  }
  return images;
}

export function validateProject(meta, images, registry) {
  for (const [id, hash] of Object.entries(meta.fingerprints)) {
    ensure(isHash(hash) && registry.byId.get(id)?.sha256 === hash, 'source-mismatch');
  }
  const staged = stagedRegistry(images, registry);
  for (const record of meta.comparisons) {
    ensure(!checkView(record, staged), 'source-mismatch');
    record.pins.forEach((p, i) => {
      const source = record.inputs[i];
      if (p.type !== 'sphere') ensure(source.sha256 === staged.byId.get(p.atlasId).sha256, 'source-mismatch');
    });
  }
  for (const record of meta.views) resolveView(record, images, registry);
  return resolveView(meta.view, images, registry);
}
