// A copy of the native grid enters this worker. Neither ROI masks nor the
// application's active label array are transferred or modified.
import {labelBounds, meshFromLabels, signedVolume} from './surfacenets.js';

self.onmessage = ({data: {shape, affine, labels, ids, maxId}}) => {
  const bounds = labelBounds(labels, maxId, shape);
  const pieces = [],
    transfer = [];
  let triangles = 0;
  for (const id of ids) {
    const box = bounds.subarray(id * 6, id * 6 + 6);
    const part = meshFromLabels(labels, id, box, shape, affine);
    if (!part) continue;
    const {positions, indices} = part;
    triangles += indices.length / 3;
    if (triangles > 3500000) throw Error('Surface exceeds interactive rendering budget');
    if (signedVolume(positions, indices) < 0) {
      for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    }
    pieces.push({id, positions, indices});
    transfer.push(positions.buffer, indices.buffer);
  }
  self.postMessage(pieces, transfer);
};
