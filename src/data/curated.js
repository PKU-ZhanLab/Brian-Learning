// Hand-curated notes and paper records, linked to atlas regions.
import {fetchJson} from './fetch.js';
import {getLoadedAtlas} from './registry.js';
import {maskCount} from '../engine/grid.js';
import {overlapWithAtlas} from '../engine/roi.js';

let promise;

export function loadCurated() {
  promise ||= fetchJson('v5/curated.json.gz?v=reading-145-surface').then(curated => {
    const byAtlasRegion = new Map();
    for (const [id, structure] of Object.entries(curated.structures)) {
      for (const [atlasId, regionId] of structure.atlas) byAtlasRegion.set(`${atlasId}:${regionId}`, id);
    }
    const papersByStructure = new Map();
    for (const paper of curated.papers) {
      for (const region of paper.regions) {
        if (!papersByStructure.has(region.structure)) papersByStructure.set(region.structure, []);
        papersByStructure.get(region.structure).push({paper, region});
      }
    }
    return {...curated, byAtlasRegion, papersByStructure};
  });
  promise.catch(() => {
    promise = null;
  });
  return promise;
}

/**
 * Curated structures that describe an ROI: the region itself when it has an
 * entry, otherwise the curated regions that hold at least a fifth of the ROI.
 */
export function structuresForRoi(curated, roi) {
  if (roi.type === 'region') {
    const direct = curated.byAtlasRegion.get(`${roi.atlas.id}:${roi.region.id}`);
    if (direct) return [{id: direct, share: 1, direct: true}];
  }
  const mask = roi.mask;
  const voxels = maskCount(mask);
  const out = [];
  for (const atlasId of ['dk', 'ho-sub']) {
    const atlas = getLoadedAtlas(atlasId);
    if (!atlas) continue;
    for (const row of overlapWithAtlas(mask, voxels, atlas)) {
      if (row.ofRoi < 0.2) break;
      const id = curated.byAtlasRegion.get(`${atlasId}:${row.region.id}`);
      if (id) out.push({id, share: row.ofRoi, direct: false, atlas, region: row.region});
    }
  }
  out.sort((a, b) => b.share - a.share);
  return out.slice(0, 3);
}
