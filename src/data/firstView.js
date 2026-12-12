import first from '../../data-sources/v5/first-view.json' with {type: 'json'};
import {fetchBytes, fetchJson} from './fetch.js';
import {decodeShells} from './startMesh.js';
import {expandSummary} from '../engine/decode.js';

export const atOpening = point => point?.every((v, i) => v === first.opening.anchor[i]);
export const openingLabel = atlas =>
  first.atlases[atlas.id]?.source === atlas.sha256 ? first.point[atlas.id] : undefined;
export const openingTemplate = first.opening;

let shellPromise;
export function firstShells(sources) {
  shellPromise ||= fetchBytes(first.mesh.file, {sha256: first.mesh.sha256, priority: 'high', attempts: 1}).catch(
    error => {
      shellPromise = null;
      throw error;
    },
  );
  // The scene can reverse triangle winding. Give each scene its own arrays.
  return sources ? shellPromise.then(bytes => decodeShells(bytes, sources)) : shellPromise;
}

// Let the foreground geometry use the connection before optional startup work.
// Slice-only URLs never start a mesh request.
export function afterGeometry(callback) {
  if (!shellPromise) return callback();
  shellPromise.then(callback, callback);
}

const summaries = new Map();
let index;
export function regionSummary(roi, scope) {
  const atlas = roi.atlas;
  if (scope !== 'reported' || !atlas || atlas.custom || roi.type !== 'region' || !roi.sampledCount) return null;
  const meta = first.atlases[atlas.id];
  if (!meta || meta.source !== atlas.sha256) return null;
  // The index is also the authoritative version check and retains the
  // original request's retry behaviour if the literature server fails.
  index ||= fetchBytes('v5/lit/index.json', {sha256: first.litHash}).catch(e => {
    index = null;
    throw e;
  });
  if (!summaries.has(atlas.id)) {
    summaries.set(
      atlas.id,
      fetchJson(meta.file, {sha256: meta.sha256, attempts: 1}).catch(() => {
        summaries.delete(atlas.id);
        return null;
      }),
    );
  }
  return Promise.all([index, summaries.get(atlas.id)]).then(([, rows]) => {
    const row = rows?.[roi.region.id];
    return row ? expandSummary(row, first.size) : null;
  });
}
