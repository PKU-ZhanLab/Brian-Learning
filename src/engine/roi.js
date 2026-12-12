// A region of interest is whatever the focus points at, reduced to two forms:
//   grid + data + value  — exact voxels, for drawing outlines on slices
//   mask                 — the same region on the shared 2 mm grid, for overlap
//                          and literature queries
import {getLoadedAtlas, refLabels} from '../data/registry.js';
import {REF_GRID, REF_SIZE, maskCount, sphereMask} from './grid.js';

const cache = new Map();
const LIMIT = 16;

export function focusKey(focus) {
  if (!focus) return '';
  if (focus.type === 'region') return `r:${focus.atlasId}:${focus.regionId}`;
  if (focus.type === 'sphere') return `s:${focus.center.join(',')}:${focus.radius}`;
  if (focus.type === 'sources') return 'e:' + focus.id;
  if (focus.type === 'paper') return `p:${focus.study}`;
  if (focus.type === 'term') return `t:${focus.term}`;
  return focus.type;
}

export const isRoiFocus = focus => focus?.type === 'region' || focus?.type === 'sphere';

function remember(key, build) {
  if (cache.has(key)) {
    const hit = cache.get(key);
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const roi = build();
  cache.set(key, roi);
  if (cache.size > LIMIT) cache.delete(cache.keys().next().value);
  return roi;
}

function regionMask(atlas, region) {
  const labels = refLabels(atlas);
  const mask = new Uint8Array(REF_SIZE);
  for (let i = 0; i < REF_SIZE; i++) mask[i] = +(labels[i] === region.id);
  return mask;
}

export function clearRoiCache() {
  cache.clear();
}

/** ROI for a region or sphere focus; null until its atlas has loaded. */
export function resolveRoi(focus) {
  if (!focus) return null;
  if (focus.type === 'region') {
    const atlas = getLoadedAtlas(focus.atlasId);
    const region = atlas?.byId.get(focus.regionId);
    if (!region) return null;
    return remember(focusKey(focus), () => {
      let mask, sampledCount;
      return {
        key: focusKey(focus),
        type: 'region',
        atlas,
        region,
        grid: atlas.grid,
        data: atlas.data,
        value: region.id,
        mm3: region.mm3,
        anchor: region.c,
        get sampledCount() {
          return (sampledCount ??= maskCount(this.mask));
        },
        get mask() {
          mask ||= regionMask(atlas, region);
          return mask;
        },
      };
    });
  }
  if (focus.type === 'sphere') {
    return remember(focusKey(focus), () => {
      const mask = sphereMask(focus.center, focus.radius);
      return {
        key: focusKey(focus),
        type: 'sphere',
        center: focus.center,
        radius: focus.radius,
        grid: REF_GRID,
        data: mask,
        value: 1,
        mask,
        sampledCount: maskCount(mask),
        mm3: maskCount(mask) * 8,
        anchor: focus.center,
      };
    });
  }
  return null;
}

/**
 * How a mask is shared out among the regions of an atlas.
 * Returns rows sorted by overlap: share of the ROI, share of the region, Dice.
 */
export function overlapWithAtlas(mask, maskVoxels, atlas) {
  const labels = refLabels(atlas);
  atlas.refCounts ||= (() => {
    const counts = new Uint32Array(atlas.maxId + 1);
    for (let i = 0; i < REF_SIZE; i++) counts[labels[i]]++;
    return counts;
  })();
  const hits = new Map();
  for (let i = 0; i < REF_SIZE; i++) {
    if (!mask[i]) continue;
    const id = labels[i];
    if (id) hits.set(id, (hits.get(id) || 0) + 1);
  }
  const rows = [];
  for (const [id, n] of hits) {
    const region = atlas.byId.get(id);
    if (!region) continue;
    const size = atlas.refCounts[id] || 1;
    rows.push({region, voxels: n, ofRoi: n / maskVoxels, ofRegion: n / size, dice: (2 * n) / (maskVoxels + size)});
  }
  rows.sort((a, b) => b.voxels - a.voxels);
  return rows;
}

export function dice(maskA, maskB) {
  let a = 0,
    b = 0,
    both = 0;
  for (let i = 0; i < REF_SIZE; i++) {
    const inA = maskA[i],
      inB = maskB[i];
    if (inA) a++;
    if (inB) b++;
    if (inA && inB) both++;
  }
  return {a, b, both, dice: a + b ? (2 * both) / (a + b) : 0, jaccard: a + b - both ? both / (a + b - both) : 0};
}
