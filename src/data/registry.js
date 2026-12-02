// The atlas library: one registry, labels for every atlas, volumes on demand.
import {fetchJson, fetchTyped, fetchBytes} from './fetch.js';
import {indexToWorld, makeGrid, resampleToRef, worldToIndex} from '../engine/grid.js';
import {assignColors, buildLut} from '../engine/colors.js';

let registryPromise;
let registryValue = null;
let customCount = 0;
const atlasPromises = new Map();
const loadedAtlases = new Map();
const listeners = new Set();

export function loadRegistry() {
  registryPromise ||= fetchJson('v5/registry.json').then(async registry => {
    const labels = await fetchJson('v5/labels.json.gz');
    registry.atlases.forEach(atlas => {
      atlas.regions = assignColors(labels[atlas.id]);
      atlas.byId = new Map(atlas.regions.map(region => [region.id, region]));
      atlas.maxId = atlas.regions.reduce((max, region) => Math.max(max, region.id), 0);
      atlas.lut = buildLut(atlas.regions, atlas.maxId);
      atlas.grid = makeGrid(atlas.shape, atlas.affine);
    });
    registry.byId = new Map(registry.atlases.map(atlas => [atlas.id, atlas]));
    registryValue = registry;
    return registry;
  });
  return registryPromise;
}

/** Atlas metadata with its voxel data attached. */
export function loadAtlas(id) {
  if (!atlasPromises.has(id)) {
    atlasPromises.set(id, loadRegistry().then(async registry => {
      const atlas = registry.byId.get(id);
      if (!atlas) throw new Error(`Unknown atlas ${id}`);
      atlas.data = await fetchTyped(atlas.file, atlas.dtype);
      if (atlas.data.length !== atlas.grid.size) throw new Error(`${id}: volume does not match its shape`);
      loadedAtlases.set(id, atlas);
      for (const listener of listeners) listener(id);
      return atlas;
    }));
  }
  return atlasPromises.get(id);
}

export const getLoadedAtlas = id => loadedAtlases.get(id) || null;
export const loadedAtlasIds = () => [...loadedAtlases.keys()];

export function onAtlasLoaded(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function loadAllAtlases() {
  const registry = await loadRegistry();
  for (const atlas of registry.atlases) await loadAtlas(atlas.id);
  return registry;
}

/** Label id of an atlas at a world point (0 where unlabelled). */
export function labelAt(atlas, x, y, z) {
  const index = worldToIndex(atlas.grid, x, y, z);
  return index < 0 ? 0 : atlas.data[index];
}

/** Labels on the shared 2 mm grid, cached per atlas. */
export function refLabels(atlas) {
  atlas.ref ||= resampleToRef(atlas.grid, atlas.data, Uint16Array);
  return atlas.ref;
}

let templatePromise;
export function loadTemplate() {
  templatePromise ||= loadRegistry().then(async registry => {
    const meta = registry.template.t1;
    const data = await fetchTyped(meta.file, meta.dtype);
    return {meta, data, grid: makeGrid(meta.shape, meta.affine)};
  });
  return templatePromise;
}

let maskPromise;
export function loadBrainMask() {
  maskPromise ||= loadRegistry().then(registry => fetchTyped(registry.template.brainMask.file, 'uint8'));
  return maskPromise;
}

/** Mesh packed by scripts/v5/build_surfaces.mjs. */
export async function loadSurface(file) {
  const bytes = await fetchBytes(file);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerBytes = view.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headerBytes)));
  const start = bytes.byteOffset + 4 + headerBytes;
  const positions = new Float32Array(bytes.buffer.slice(start, start + header.vertices * 12));
  const indexBytes = header.indexType === 'uint16' ? 2 : 4;
  const indexStart = start + header.vertices * 12;
  const raw = bytes.buffer.slice(indexStart, indexStart + header.triangles * 3 * indexBytes);
  const indices = header.indexType === 'uint16' ? new Uint16Array(raw) : new Uint32Array(raw);
  const maskStart = indexStart + header.triangles * 3 * indexBytes;
  const cortex = header.cortexMask ? new Uint8Array(bytes.buffer.slice(maskStart, maskStart + header.vertices)) : null;
  return {...header, positions, indices, cortex};
}

/**
 * Turn a label image someone imported into an atlas like any other, so its
 * regions can be listed, compared and looked up in the literature.
 * `names(id)` supplies a region name for each label value.
 */
export function registerCustomAtlas({title, shape, affine, data, ids, names}) {
  if (!registryValue) throw new Error('Registry not loaded');
  const grid = makeGrid(shape, affine);
  const maxId = ids[ids.length - 1];
  const volume = data instanceof Uint16Array ? data : Uint16Array.from(data);
  const count = new Uint32Array(maxId + 1);
  const sum = new Float64Array((maxId + 1) * 3);
  for (let i = 0; i < volume.length; i++) {
    const id = volume[i];
    if (!id) continue;
    const world = indexToWorld(grid, i);
    count[id]++;
    sum[id * 3] += world[0];
    sum[id * 3 + 1] += world[1];
    sum[id * 3 + 2] += world[2];
  }
  // Anchor each region on the voxel nearest its centre of mass.
  const best = new Float64Array(maxId + 1).fill(Infinity);
  const anchor = new Float32Array((maxId + 1) * 3);
  for (let i = 0; i < volume.length; i++) {
    const id = volume[i];
    if (!id) continue;
    const world = indexToWorld(grid, i);
    const d = (world[0] - sum[id * 3] / count[id]) ** 2 + (world[1] - sum[id * 3 + 1] / count[id]) ** 2 + (world[2] - sum[id * 3 + 2] / count[id]) ** 2;
    if (d < best[id]) {
      best[id] = d;
      anchor.set(world, id * 3);
    }
  }
  const regions = assignColors(ids.filter(id => count[id]).map(id => ({
    id,
    name: names(id),
    hemi: anchor[id * 3] < -4 ? 'L' : anchor[id * 3] > 4 ? 'R' : 'B',
    n: count[id],
    mm3: Math.round(count[id] * grid.voxelVolume),
    c: [Math.round(anchor[id * 3] * 10) / 10, Math.round(anchor[id * 3 + 1] * 10) / 10, Math.round(anchor[id * 3 + 2] * 10) / 10],
  })));
  const id = `user-${++customCount}`;
  const atlas = {
    id, name: {en: title, zh: title}, short: title.length > 14 ? `${title.slice(0, 13)}…` : title,
    kind: 'user', coverage: 'whole', alignment: 'user', cite: '', license: '', source: '',
    about: {en: 'An image you imported. It stays in this browser tab and is treated as MNI152 space.', zh: '你导入的影像。它只保留在这个浏览器标签页中，并按 MNI152 空间处理。'},
    shape, affine, count: regions.length, regions, byId: new Map(regions.map(region => [region.id, region])),
    maxId, lut: buildLut(regions, maxId), grid, data: volume, custom: true,
  };
  registryValue.atlases.push(atlas);
  registryValue.byId.set(id, atlas);
  loadedAtlases.set(id, atlas);
  atlasPromises.set(id, Promise.resolve(atlas));
  for (const listener of listeners) listener(id);
  return atlas;
}
