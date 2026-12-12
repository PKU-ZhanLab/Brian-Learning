// Each element of a comparison matrix must refer to the same lattice.
// Keep exact labels where possible. No interpolation or marker for a lost ROI.
import {makeGrid, REF_GRID, worldToIndex, indexToWorld} from './grid.js';

export const FINE_GRID = makeGrid([181, 217, 181], [1, 0, 0, -90, 0, 1, 0, -126, 0, 0, 1, -72, 0, 0, 0, 1]);

export function sameGrid(a, b) {
  return a === b || (a.nx === b.nx && a.ny === b.ny && a.nz === b.nz && a.affine.every((v, i) => v === b.affine[i]));
}

export const spacing = grid => [0, 1, 2].map(i => Math.hypot(grid.affine[i], grid.affine[i + 4], grid.affine[i + 8]));

// target is the original source grid or one of the two axis-aligned reference grids.
export function sampleMask(roi, target) {
  const {data, grid, value} = roi;
  const mask = new Uint8Array(target.size);
  if (data && sameGrid(grid, target)) {
    if (data.length !== grid.size) throw new Error('Invalid ROI size');
    for (let n = 0; n < data.length; n++) mask[n] = +(data[n] === value);
    return mask;
  }
  if (!target.axisAligned) throw new Error('Expected an axis-aligned target');
  const m = target.affine;
  const isSphere = roi.type === 'sphere';
  const [cx, cy, cz] = roi.center || [];
  const r2 = roi.radius ** 2;
  for (let k = 0, n = 0; k < target.nz; k++) {
    const z = m[10] * k + m[11];
    for (let j = 0; j < target.ny; j++) {
      const y = m[5] * j + m[7];
      const yz2 = isSphere ? (z - cz) ** 2 + (y - cy) ** 2 : 0;
      for (let i = 0; i < target.nx; i++, n++) {
        const x = m[0] * i + m[3];
        if (isSphere) mask[n] = +((x - cx) ** 2 + yz2 <= r2);
        else {
          const at = worldToIndex(grid, x, y, z);
          mask[n] = +(at >= 0 && data[at] === value);
        }
      }
    }
  }
  return mask;
}

export function compare(rois, sampling = 'auto') {
  if (rois.length < 2 || rois.length > 8) throw new Error('Expected 2–8 ROIs');
  const first = rois[0].grid;
  const common = rois.every(roi => sameGrid(first, roi.grid));
  const grid = sampling === '2' ? REF_GRID : sampling === '1' || !common ? FINE_GRID : first;
  const sharedGrid = common && sameGrid(first, grid);
  // One bit per ROI keeps peak memory linear in the grid size, even for 8 pins.
  const bits = new Uint8Array(grid.size);
  const counts = rois.map((roi, i) => {
    const mask = sampleMask(roi, grid);
    const flag = 1 << i;
    let count = 0;
    for (let n = 0; n < mask.length; n++) {
      if (mask[n]) {
        bits[n] |= flag;
        count++;
      }
    }
    return count;
  });
  const frequencies = new Uint32Array(1 << rois.length);
  for (let n = 0; n < bits.length; n++) frequencies[bits[n]]++;
  const pairs = [];
  for (let i = 0; i < counts.length; i++) {
    for (let j = i + 1; j < counts.length; j++) {
      const a = counts[i],
        b = counts[j];
      const flags = (1 << i) | (1 << j);
      let both = 0;
      for (let n = flags; n < frequencies.length; n++) if ((n & flags) === flags) both += frequencies[n];
      const valid = a > 0 && b > 0;
      pairs.push({
        i,
        j,
        a,
        b,
        both: valid ? both : null,
        dice: valid ? (2 * both) / (a + b) : null,
        jaccard: valid ? both / (a + b - both) : null,
      });
    }
  }
  return {grid, sharedGrid, counts, pairs};
}

export function intersectionMask(a, b, grid) {
  const mask = sampleMask(a, grid);
  const other = sampleMask(b, grid);
  for (let n = 0; n < mask.length; n++) mask[n] &= other[n];
  return mask;
}

// A centroid can fall between two disconnected components. Navigate to the
// nearest real intersection voxel, never to the unconstrained centroid.
export function sharedPoint(mask, grid) {
  let x = 0,
    y = 0,
    z = 0,
    count = 0;
  for (let n = 0; n < mask.length; n++) {
    if (!mask[n]) continue;
    const p = indexToWorld(grid, n);
    x += p[0];
    y += p[1];
    z += p[2];
    count++;
  }
  if (!count) return null;
  x /= count;
  y /= count;
  z /= count;
  let best = Infinity,
    point;
  for (let n = 0; n < mask.length; n++) {
    if (!mask[n]) continue;
    const p = indexToWorld(grid, n);
    const distance = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2;
    if (distance < best) {
      point = p;
      best = distance;
    }
  }
  return point;
}
