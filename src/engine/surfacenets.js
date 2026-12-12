// Smooth meshes from voxel masks (naive surface nets, after M. Lysenko), used
// to show regions that lie under the cortical surface.
import {REF_SHAPE, REF_AFFINE} from './grid.js';

const CUBE_EDGES = new Int32Array(24);
const EDGE_TABLE = new Int32Array(256);
{
  let k = 0;
  for (let i = 0; i < 8; i++) {
    for (let j = 1; j <= 4; j <<= 1) {
      const p = i ^ j;
      if (i <= p) {
        CUBE_EDGES[k++] = i;
        CUBE_EDGES[k++] = p;
      }
    }
  }
  for (let i = 0; i < 256; i++) {
    let mask = 0;
    for (let j = 0; j < 24; j += 2) {
      const a = Boolean(i & (1 << CUBE_EDGES[j]));
      const b = Boolean(i & (1 << CUBE_EDGES[j + 1]));
      if (a !== b) mask |= 1 << (j >> 1);
    }
    EDGE_TABLE[i] = mask;
  }
}

/**
 * Surface of the cells where `inside[x + nx * (y + ny * z)]` is non-zero.
 * The box must have an empty one-voxel border. Positions are in box voxel units.
 */
export function surfaceNets(inside, dims) {
  const [nx, ny, nz] = dims;
  const positions = [];
  const quads = [];
  const R = [1, nx + 1, (nx + 1) * (ny + 1)];
  const buffer = new Int32Array(R[2] * 2);
  const corner = new Uint8Array(8);
  const x = [0, 0, 0];
  let n = 0;
  let bufferNo = 1;
  for (x[2] = 0; x[2] < nz - 1; x[2]++, n += nx, bufferNo ^= 1, R[2] = -R[2]) {
    let m = 1 + (nx + 1) * (1 + bufferNo * (ny + 1));
    for (x[1] = 0; x[1] < ny - 1; x[1]++, n++, m += 2) {
      for (x[0] = 0; x[0] < nx - 1; x[0]++, n++, m++) {
        let mask = 0,
          g = 0,
          index = n;
        for (let k = 0; k < 2; k++, index += nx * (ny - 2)) {
          for (let j = 0; j < 2; j++, index += nx - 2) {
            for (let i = 0; i < 2; i++, g++, index++) {
              const filled = inside[index] ? 1 : 0;
              corner[g] = filled;
              mask |= filled << g;
            }
          }
        }
        if (mask === 0 || mask === 0xff) continue;
        const edgeMask = EDGE_TABLE[mask];
        let vx = 0,
          vy = 0,
          vz = 0,
          crossings = 0;
        for (let e = 0; e < 12; e++) {
          if (!(edgeMask & (1 << e))) continue;
          crossings++;
          const e0 = CUBE_EDGES[e << 1],
            e1 = CUBE_EDGES[(e << 1) + 1];
          // Binary data: every crossing sits at the middle of its edge.
          vx += ((e0 & 1) + (e1 & 1)) / 2;
          vy += (((e0 >> 1) & 1) + ((e1 >> 1) & 1)) / 2;
          vz += (((e0 >> 2) & 1) + ((e1 >> 2) & 1)) / 2;
        }
        buffer[m] = positions.length / 3;
        positions.push(x[0] + vx / crossings, x[1] + vy / crossings, x[2] + vz / crossings);
        for (let axis = 0; axis < 3; axis++) {
          if (!(edgeMask & (1 << axis))) continue;
          const iu = (axis + 1) % 3,
            iv = (axis + 2) % 3;
          if (x[iu] === 0 || x[iv] === 0) continue;
          const du = R[iu],
            dv = R[iv];
          if (mask & 1) quads.push(buffer[m], buffer[m - du], buffer[m - du - dv], buffer[m - dv]);
          else quads.push(buffer[m], buffer[m - dv], buffer[m - du - dv], buffer[m - du]);
        }
      }
    }
  }
  const indices = new Uint32Array((quads.length / 4) * 6);
  for (let q = 0, t = 0; q < quads.length; q += 4) {
    indices[t++] = quads[q];
    indices[t++] = quads[q + 1];
    indices[t++] = quads[q + 2];
    indices[t++] = quads[q];
    indices[t++] = quads[q + 2];
    indices[t++] = quads[q + 3];
  }
  return {positions: Float32Array.from(positions), indices};
}

/** Pull each vertex towards the mean of its neighbours to remove the voxel staircase. */
export function smoothMesh(positions, indices, iterations = 2, strength = 0.6) {
  const count = positions.length / 3;
  const sums = new Float32Array(count * 3);
  const degree = new Uint16Array(count);
  for (let pass = 0; pass < iterations; pass++) {
    sums.fill(0);
    degree.fill(0);
    for (let t = 0; t < indices.length; t += 3) {
      for (let c = 0; c < 3; c++) {
        const a = indices[t + c],
          b = indices[t + ((c + 1) % 3)];
        sums[a * 3] += positions[b * 3];
        sums[a * 3 + 1] += positions[b * 3 + 1];
        sums[a * 3 + 2] += positions[b * 3 + 2];
        degree[a]++;
      }
    }
    for (let v = 0; v < count; v++) {
      if (!degree[v]) continue;
      for (let c = 0; c < 3; c++) {
        const mean = sums[v * 3 + c] / degree[v];
        positions[v * 3 + c] += (mean - positions[v * 3 + c]) * strength;
      }
    }
  }
  return positions;
}

/** Signed volume of a closed mesh; positive when triangles face outwards. */
export function signedVolume(positions, indices) {
  let volume = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3,
      b = indices[t + 1] * 3,
      c = indices[t + 2] * 3;
    volume +=
      positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1]) -
      positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c]) +
      positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c]);
  }
  return volume / 6;
}

/** Bounding boxes of every label on the reference grid, in one pass. */
export function labelBounds(labels, maxId, shape = REF_SHAPE) {
  const [nx, ny, nz] = shape;
  const bounds = new Int16Array((maxId + 1) * 6);
  for (let id = 0; id <= maxId; id++) {
    bounds[id * 6] = nx;
    bounds[id * 6 + 2] = ny;
    bounds[id * 6 + 4] = nz;
    bounds[id * 6 + 1] = bounds[id * 6 + 3] = bounds[id * 6 + 5] = -1;
  }
  let n = 0;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++, n++) {
        const id = labels[n];
        if (!id || id > maxId) continue;
        const o = id * 6;
        if (i < bounds[o]) bounds[o] = i;
        if (i > bounds[o + 1]) bounds[o + 1] = i;
        if (j < bounds[o + 2]) bounds[o + 2] = j;
        if (j > bounds[o + 3]) bounds[o + 3] = j;
        if (k < bounds[o + 4]) bounds[o + 4] = k;
        if (k > bounds[o + 5]) bounds[o + 5] = k;
      }
    }
  }
  return bounds;
}

/**
 * World-space mesh (MNI mm) of the reference-grid voxels equal to `value`.
 * `box` is [i0, i1, j0, j1, k0, k1]; omit it to scan the whole grid.
 */
export function meshFromLabels(labels, value, box, shape = REF_SHAPE, m = REF_AFFINE) {
  const [nx, ny, nz] = shape;
  let [i0, i1, j0, j1, k0, k1] = box || [0, nx - 1, 0, ny - 1, 0, nz - 1];
  if (!box) {
    i0 = nx;
    j0 = ny;
    k0 = nz;
    i1 = j1 = k1 = -1;
    let n = 0;
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++, n++) {
          if (labels[n] !== value) continue;
          if (i < i0) i0 = i;
          if (i > i1) i1 = i;
          if (j < j0) j0 = j;
          if (j > j1) j1 = j;
          if (k < k0) k0 = k;
          if (k > k1) k1 = k;
        }
      }
    }
  }
  if (i1 < i0) return null;
  const dims = [i1 - i0 + 3, j1 - j0 + 3, k1 - k0 + 3];
  const inside = new Uint8Array(dims[0] * dims[1] * dims[2]);
  for (let k = k0; k <= k1; k++) {
    for (let j = j0; j <= j1; j++) {
      const source = i0 + nx * (j + ny * k);
      const target = 1 + dims[0] * (j - j0 + 1 + dims[1] * (k - k0 + 1));
      for (let i = 0; i <= i1 - i0; i++) inside[target + i] = labels[source + i] === value ? 1 : 0;
    }
  }
  const mesh = surfaceNets(inside, dims);
  if (!mesh.indices.length) return null;
  smoothMesh(mesh.positions, mesh.indices, 2, 0.55);
  const p = mesh.positions;
  for (let v = 0; v < p.length; v += 3) {
    const x = p[v] + i0 - 1,
      y = p[v + 1] + j0 - 1,
      z = p[v + 2] + k0 - 1;
    for (let c = 0; c < 3; c++) p[v + c] = m[4 * c] * x + m[4 * c + 1] * y + m[4 * c + 2] * z + m[4 * c + 3];
  }
  return mesh;
}
