// Voxel grids and the affine maths that ties them to MNI millimetres.
// Every volume is RAS+ and x-fastest: index = i + nx * (j + ny * k).

export const REF_SHAPE = [91, 109, 91];
export const REF_AFFINE = [2, 0, 0, -90, 0, 2, 0, -126, 0, 0, 2, -72, 0, 0, 0, 1];
export const REF_SIZE = REF_SHAPE[0] * REF_SHAPE[1] * REF_SHAPE[2];

/** Inverse of a 4x4 affine given row-major; the last row must be 0 0 0 1. */
export function invertAffine(m) {
  const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) throw new Error('Affine is not invertible');
  const r = [
    A / det, (c * h - b * i) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, (c * d - a * f) / det,
    C / det, (b * g - a * h) / det, (a * e - b * d) / det,
  ];
  return [
    r[0], r[1], r[2], -(r[0] * tx + r[1] * ty + r[2] * tz),
    r[3], r[4], r[5], -(r[3] * tx + r[4] * ty + r[5] * tz),
    r[6], r[7], r[8], -(r[6] * tx + r[7] * ty + r[8] * tz),
    0, 0, 0, 1,
  ];
}

export function makeGrid(shape, affine) {
  const [nx, ny, nz] = shape;
  const inv = invertAffine(affine);
  const axisAligned =
    affine[1] === 0 && affine[2] === 0 && affine[4] === 0 && affine[6] === 0 && affine[8] === 0 && affine[9] === 0;
  return {
    nx, ny, nz,
    size: nx * ny * nz,
    strideY: nx,
    strideZ: nx * ny,
    affine,
    inv,
    axisAligned,
    voxelVolume: Math.abs(
      affine[0] * (affine[5] * affine[10] - affine[6] * affine[9]) -
      affine[1] * (affine[4] * affine[10] - affine[6] * affine[8]) +
      affine[2] * (affine[4] * affine[9] - affine[5] * affine[8]),
    ),
  };
}

export const REF_GRID = makeGrid(REF_SHAPE, REF_AFFINE);

/** Nearest voxel index for a world point, or -1 outside the volume. */
export function worldToIndex(grid, x, y, z) {
  const m = grid.inv;
  const i = Math.round(m[0] * x + m[1] * y + m[2] * z + m[3]);
  const j = Math.round(m[4] * x + m[5] * y + m[6] * z + m[7]);
  const k = Math.round(m[8] * x + m[9] * y + m[10] * z + m[11]);
  if (i < 0 || j < 0 || k < 0 || i >= grid.nx || j >= grid.ny || k >= grid.nz) return -1;
  return i + grid.nx * (j + grid.ny * k);
}

export function indexToWorld(grid, index) {
  const i = index % grid.nx;
  const j = Math.floor(index / grid.nx) % grid.ny;
  const k = Math.floor(index / grid.strideZ);
  const m = grid.affine;
  return [
    m[0] * i + m[1] * j + m[2] * k + m[3],
    m[4] * i + m[5] * j + m[6] * k + m[7],
    m[8] * i + m[9] * j + m[10] * k + m[11],
  ];
}

/** Continuous voxel coordinates, for interpolation. */
export function worldToVoxel(grid, x, y, z, out = [0, 0, 0]) {
  const m = grid.inv;
  out[0] = m[0] * x + m[1] * y + m[2] * z + m[3];
  out[1] = m[4] * x + m[5] * y + m[6] * z + m[7];
  out[2] = m[8] * x + m[9] * y + m[10] * z + m[11];
  return out;
}

/** Index on the shared 2 mm reference grid, or -1 outside it. */
export function refIndex(x, y, z) {
  const i = Math.round((x + 90) / 2);
  const j = Math.round((y + 126) / 2);
  const k = Math.round((z + 72) / 2);
  if (i < 0 || j < 0 || k < 0 || i > 90 || j > 108 || k > 90) return -1;
  return i + 91 * (j + 109 * k);
}

export function refWorld(index) {
  const i = index % 91;
  const j = Math.floor(index / 91) % 109;
  const k = Math.floor(index / 9919);
  return [i * 2 - 90, j * 2 - 126, k * 2 - 72];
}

/** A volume's values looked up at every reference-grid voxel centre (nearest neighbour). */
export function resampleToRef(grid, data, Out = Uint16Array) {
  const out = new Out(REF_SIZE);
  if (grid.nx === 91 && grid.ny === 109 && grid.nz === 91 && grid.affine.every((v, n) => v === REF_AFFINE[n])) {
    out.set(data);
    return out;
  }
  const m = grid.inv;
  let n = 0;
  for (let k = 0; k < 91; k++) {
    const z = k * 2 - 72;
    for (let j = 0; j < 109; j++) {
      const y = j * 2 - 126;
      for (let i = 0; i < 91; i++, n++) {
        const x = i * 2 - 90;
        const vi = Math.round(m[0] * x + m[1] * y + m[2] * z + m[3]);
        const vj = Math.round(m[4] * x + m[5] * y + m[6] * z + m[7]);
        const vk = Math.round(m[8] * x + m[9] * y + m[10] * z + m[11]);
        if (vi < 0 || vj < 0 || vk < 0 || vi >= grid.nx || vj >= grid.ny || vk >= grid.nz) continue;
        out[n] = data[vi + grid.nx * (vj + grid.ny * vk)];
      }
    }
  }
  return out;
}

/** Trilinear sample of a scalar volume at a world point; 0 outside. */
export function sampleLinear(grid, data, x, y, z) {
  const m = grid.inv;
  const fx = m[0] * x + m[1] * y + m[2] * z + m[3];
  const fy = m[4] * x + m[5] * y + m[6] * z + m[7];
  const fz = m[8] * x + m[9] * y + m[10] * z + m[11];
  const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
  if (i < 0 || j < 0 || k < 0 || i >= grid.nx - 1 || j >= grid.ny - 1 || k >= grid.nz - 1) return 0;
  const dx = fx - i, dy = fy - j, dz = fz - k;
  const o = i + grid.nx * (j + grid.ny * k);
  const sy = grid.strideY, sz = grid.strideZ;
  const c00 = data[o] * (1 - dx) + data[o + 1] * dx;
  const c10 = data[o + sy] * (1 - dx) + data[o + sy + 1] * dx;
  const c01 = data[o + sz] * (1 - dx) + data[o + sz + 1] * dx;
  const c11 = data[o + sz + sy] * (1 - dx) + data[o + sz + sy + 1] * dx;
  return (c00 * (1 - dy) + c10 * dy) * (1 - dz) + (c01 * (1 - dy) + c11 * dy) * dz;
}

/** Reference-grid mask of a sphere. Radius in millimetres. */
export function sphereMask(center, radius) {
  const mask = new Uint8Array(REF_SIZE);
  const [cx, cy, cz] = center;
  const r2 = radius * radius;
  const i0 = Math.max(0, Math.floor((cx - radius + 90) / 2)), i1 = Math.min(90, Math.ceil((cx + radius + 90) / 2));
  const j0 = Math.max(0, Math.floor((cy - radius + 126) / 2)), j1 = Math.min(108, Math.ceil((cy + radius + 126) / 2));
  const k0 = Math.max(0, Math.floor((cz - radius + 72) / 2)), k1 = Math.min(90, Math.ceil((cz + radius + 72) / 2));
  let count = 0;
  for (let k = k0; k <= k1; k++) {
    const dz = k * 2 - 72 - cz;
    for (let j = j0; j <= j1; j++) {
      const dy = j * 2 - 126 - cy;
      for (let i = i0; i <= i1; i++) {
        const dx = i * 2 - 90 - cx;
        if (dx * dx + dy * dy + dz * dz <= r2) {
          mask[i + 91 * (j + 109 * k)] = 1;
          count++;
        }
      }
    }
  }
  if (!count) {
    const n = refIndex(cx, cy, cz);
    if (n >= 0) mask[n] = 1;
  }
  return mask;
}

export function maskCount(mask) {
  let n = 0;
  for (let i = 0; i < mask.length; i++) n += mask[i] ? 1 : 0;
  return n;
}

/** Centre of mass of a reference-grid mask, snapped to a voxel inside it. */
export function maskAnchor(mask) {
  let sx = 0, sy = 0, sz = 0, n = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const w = refWorld(i);
    sx += w[0]; sy += w[1]; sz += w[2]; n++;
  }
  if (!n) return null;
  const c = [sx / n, sy / n, sz / n];
  let best = -1, bestD = Infinity;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const w = refWorld(i);
    const d = (w[0] - c[0]) ** 2 + (w[1] - c[1]) ** 2 + (w[2] - c[2]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return refWorld(best);
}
