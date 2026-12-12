// Software compositor for one anatomical slice.
//
// A frame says where each image pixel sits in MNI space. Every item (template,
// label volume, statistical map, highlighted region) is sampled through its own
// inverse affine, so volumes on different grids stack without resampling.

export const BOUNDS = {x: [-80, 80], y: [-114, 82], z: [-72, 90]};

export const VIEWS = {
  axial: {u: 0, v: 1, w: 2, name: 'z'},
  coronal: {u: 0, v: 2, w: 1, name: 'y'},
  sagittal: {u: 1, v: 2, w: 0, name: 'x'},
};

const AXES = ['x', 'y', 'z'];

export function viewExtent(view) {
  const {u, v} = VIEWS[view];
  const bu = BOUNDS[AXES[u]];
  const bv = BOUNDS[AXES[v]];
  return {width: bu[1] - bu[0], height: bv[1] - bv[0], bu, bv};
}

/**
 * Pixel-to-world mapping for a view.
 * `scale` is image pixels per millimetre. With the radiological convention the
 * left hemisphere is drawn on the right of axial and coronal views.
 */
export function makeFrame(view, cursor, scale, convention = 'neuro') {
  const {u, v, w} = VIEWS[view];
  const {width, height, bu, bv} = viewExtent(view);
  const W = Math.max(1, Math.round(width * scale));
  const H = Math.max(1, Math.round(height * scale));
  const flip = convention === 'radio' && u === 0;
  const step = 1 / scale;
  const origin = [0, 0, 0];
  const du = [0, 0, 0];
  const dv = [0, 0, 0];
  origin[u] = flip ? bu[1] - step / 2 : bu[0] + step / 2;
  origin[v] = bv[1] - step / 2;
  origin[w] = cursor[w];
  du[u] = flip ? -step : step;
  dv[v] = -step;
  return {view, W, H, origin, du, dv, scale, flip, u, v, w, bu, bv};
}

/** Image pixel (fractional) of a world point in a frame. */
export function worldToPixel(frame, point) {
  const col = (point[frame.u] - frame.origin[frame.u]) / frame.du[frame.u];
  const row = (point[frame.v] - frame.origin[frame.v]) / frame.dv[frame.v];
  return [col + 0.5, row + 0.5];
}

export function pixelToWorld(frame, col, row, cursor) {
  const point = [cursor[0], cursor[1], cursor[2]];
  point[frame.u] = frame.origin[frame.u] + (col - 0.5) * frame.du[frame.u];
  point[frame.v] = frame.origin[frame.v] + (row - 0.5) * frame.dv[frame.v];
  return point;
}

function mapper(grid, frame) {
  const m = grid.inv;
  const o = frame.origin,
    a = frame.du,
    b = frame.dv;
  return [
    m[0] * o[0] + m[1] * o[1] + m[2] * o[2] + m[3],
    m[4] * o[0] + m[5] * o[1] + m[6] * o[2] + m[7],
    m[8] * o[0] + m[9] * o[1] + m[10] * o[2] + m[11],
    m[0] * a[0] + m[1] * a[1] + m[2] * a[2],
    m[4] * a[0] + m[5] * a[1] + m[6] * a[2],
    m[8] * a[0] + m[9] * a[1] + m[10] * a[2],
    m[0] * b[0] + m[1] * b[1] + m[2] * b[2],
    m[4] * b[0] + m[5] * b[1] + m[6] * b[2],
    m[8] * b[0] + m[9] * b[1] + m[10] * b[2],
  ];
}

let scratchLabels = new Uint16Array(0);
let scratchValues = new Float32Array(0);

function sampleNearest(out, W, H, grid, data, frame) {
  const [bx, by, bz, ux, uy, uz, vx, vy, vz] = mapper(grid, frame);
  const {nx, ny, nz} = grid;
  let p = 0;
  for (let row = 0; row < H; row++) {
    let fx = bx + row * vx,
      fy = by + row * vy,
      fz = bz + row * vz;
    for (let col = 0; col < W; col++, p++, fx += ux, fy += uy, fz += uz) {
      if (fx < -0.5 || fy < -0.5 || fz < -0.5) {
        out[p] = 0;
        continue;
      }
      const i = (fx + 0.5) | 0,
        j = (fy + 0.5) | 0,
        k = (fz + 0.5) | 0;
      out[p] = i >= nx || j >= ny || k >= nz ? 0 : data[i + nx * (j + ny * k)];
    }
  }
}

function sampleLinearPlane(out, W, H, grid, data, frame) {
  const [bx, by, bz, ux, uy, uz, vx, vy, vz] = mapper(grid, frame);
  const {nx, ny, nz} = grid;
  const sy = nx,
    sz = nx * ny;
  const mx = nx - 1,
    my = ny - 1,
    mz = nz - 1;
  let p = 0;
  for (let row = 0; row < H; row++) {
    let fx = bx + row * vx,
      fy = by + row * vy,
      fz = bz + row * vz;
    for (let col = 0; col < W; col++, p++, fx += ux, fy += uy, fz += uz) {
      if (fx < 0 || fy < 0 || fz < 0 || fx >= mx || fy >= my || fz >= mz) {
        out[p] = 0;
        continue;
      }
      const i = fx | 0,
        j = fy | 0,
        k = fz | 0;
      const dx = fx - i,
        dy = fy - j,
        dz = fz - k;
      const n = i + nx * (j + ny * k);
      const c00 = data[n] + (data[n + 1] - data[n]) * dx;
      const c10 = data[n + sy] + (data[n + sy + 1] - data[n + sy]) * dx;
      const c01 = data[n + sz] + (data[n + sz + 1] - data[n + sz]) * dx;
      const c11 = data[n + sz + sy] + (data[n + sz + sy + 1] - data[n + sz + sy]) * dx;
      const c0 = c00 + (c10 - c00) * dy;
      const c1 = c01 + (c11 - c01) * dy;
      out[p] = c0 + (c1 - c0) * dz;
    }
  }
}

// dst is 0xAABBGGRR; source colour (r, g, b) is laid over it with `alpha`.
function blend(dst, r, g, b, alpha) {
  const dstA = dst >>> 24;
  if (dstA === 255) {
    const inv = 1 - alpha;
    const R = ((dst & 255) * inv + r * alpha) | 0;
    const G = (((dst >>> 8) & 255) * inv + g * alpha) | 0;
    const B = (((dst >>> 16) & 255) * inv + b * alpha) | 0;
    return (0xff000000 | (B << 16) | (G << 8) | R) >>> 0;
  }
  // Over a transparent or partly transparent pixel (outside the head).
  const under = (dstA / 255) * (1 - alpha);
  const outA = alpha + under;
  if (outA <= 0) return dst;
  const R = (((dst & 255) * under + r * alpha) / outA) | 0;
  const G = ((((dst >>> 8) & 255) * under + g * alpha) / outA) | 0;
  const B = ((((dst >>> 16) & 255) * under + b * alpha) / outA) | 0;
  return ((Math.round(outA * 255) << 24) | (B << 16) | (G << 8) | R) >>> 0;
}

function drawTemplate(pixels, W, H, item, frame, invert) {
  if (scratchValues.length < W * H) scratchValues = new Float32Array(W * H);
  const values = scratchValues;
  sampleLinearPlane(values, W, H, item.grid, item.data, frame);
  const gain = item.gain ?? 1;
  const tone = item.tone;
  for (let p = 0, n = W * H; p < n; p++) {
    const value = values[p];
    if (value <= 0.5) continue;
    let grey = Math.min(255, value * gain);
    if (invert) grey = 255 - grey * 0.86;
    const alpha = value >= 28 ? 1 : value / 28;
    if (tone) {
      const t = (grey | 0) * 3;
      pixels[p] = blend(pixels[p], tone[t], tone[t + 1], tone[t + 2], alpha);
    } else {
      pixels[p] = blend(pixels[p], grey, grey, grey, alpha);
    }
  }
}

function drawLabels(pixels, W, H, item, frame) {
  if (scratchLabels.length < W * H) scratchLabels = new Uint16Array(W * H);
  const labels = scratchLabels;
  sampleNearest(labels, W, H, item.grid, item.data, frame);
  const {lut, opacity, mode} = item;
  const outline = mode === 'outline';
  const maxId = lut.length - 1;
  const last = W * H;
  for (let row = 0, p = 0; row < H; row++) {
    for (let col = 0; col < W; col++, p++) {
      const id = labels[p];
      const right = col + 1 < W ? labels[p + 1] : id;
      const below = p + W < last ? labels[p + W] : id;
      const edgeHere = id !== right || id !== below;
      if (outline) {
        if (!edgeHere && (col === 0 || labels[p - 1] === id) && (row === 0 || labels[p - W] === id)) continue;
        if (!id || id > maxId) continue;
        const c = lut[id];
        if (!c) continue;
        pixels[p] = blend(pixels[p], c & 255, (c >>> 8) & 255, (c >>> 16) & 255, opacity);
        continue;
      }
      if (!id || id > maxId) continue;
      const c = lut[id];
      if (!c) continue;
      if (edgeHere && right && below) {
        // A darker seam keeps neighbours apart when their colours are close.
        pixels[p] = blend(pixels[p], (c & 255) * 0.45, ((c >>> 8) & 255) * 0.45, ((c >>> 16) & 255) * 0.45, opacity);
      } else {
        pixels[p] = blend(pixels[p], c & 255, (c >>> 8) & 255, (c >>> 16) & 255, opacity);
      }
    }
  }
}

function drawMap(pixels, W, H, item, frame) {
  if (scratchValues.length < W * H) scratchValues = new Float32Array(W * H);
  const values = scratchValues;
  sampleLinearPlane(values, W, H, item.grid, item.data, frame);
  const {threshold, max, opacity, positive, negative} = item;
  const span = Math.max(1e-6, max - threshold);
  const soft = Math.max(1e-6, span * 0.12);
  for (let p = 0, n = W * H; p < n; p++) {
    const value = values[p];
    const magnitude = value < 0 ? -value : value;
    if (magnitude === 0 || magnitude < threshold) continue;
    const table = value < 0 ? negative : positive;
    if (!table) continue;
    const t = Math.min(1, (magnitude - threshold) / span);
    const n3 = ((t * 255) | 0) * 3;
    const alpha = opacity * Math.min(1, 0.35 + (magnitude - threshold) / soft);
    pixels[p] = blend(pixels[p], table[n3], table[n3 + 1], table[n3 + 2], alpha);
  }
}

function drawMatch(pixels, W, H, item, frame) {
  if (scratchLabels.length < W * H) scratchLabels = new Uint16Array(W * H);
  const labels = scratchLabels;
  sampleNearest(labels, W, H, item.grid, item.data, frame);
  const {value, color, fill = 0, line = 1, thick = true} = item;
  const [r, g, b] = color;
  const last = W * H;
  for (let row = 0, p = 0; row < H; row++) {
    for (let col = 0; col < W; col++, p++) {
      const inside = labels[p] === value;
      const right = col + 1 < W && labels[p + 1] === value;
      const below = p + W < last && labels[p + W] === value;
      let edge = inside !== right || inside !== below;
      if (!edge && thick) {
        const left = col > 0 && labels[p - 1] === value;
        const above = row > 0 && labels[p - W] === value;
        edge = inside !== left || inside !== above;
      }
      if (edge) pixels[p] = blend(pixels[p], r, g, b, line);
      else if (inside && fill) pixels[p] = blend(pixels[p], r, g, b, fill);
    }
  }
}

/**
 * Paint a slice into `pixels` (Uint32Array of W*H, ImageData byte order).
 * items: template | labels | map | match, drawn bottom to top.
 * A null background leaves everything outside the drawn volumes transparent.
 */
export function renderSlice(pixels, frame, items, background, invertTemplate = false) {
  const {W, H} = frame;
  const bg = background ? (0xff000000 | (background[2] << 16) | (background[1] << 8) | background[0]) >>> 0 : 0;
  pixels.fill(bg, 0, W * H);
  for (const item of items) {
    if (item.type === 'template') drawTemplate(pixels, W, H, item, frame, invertTemplate);
    else if (item.type === 'labels') drawLabels(pixels, W, H, item, frame);
    else if (item.type === 'map') drawMap(pixels, W, H, item, frame);
    else if (item.type === 'match') drawMatch(pixels, W, H, item, frame);
  }
}
