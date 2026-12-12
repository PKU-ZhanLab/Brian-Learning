// A small NIfTI-1 reader for images people bring themselves (.nii or .nii.gz).
// The voxel array is kept in file order; the affine does the orienting.
import {makeGrid} from './grid.js';

const TYPES = {
  2: [Uint8Array, 'getUint8'],
  4: [Int16Array, 'getInt16'],
  8: [Int32Array, 'getInt32'],
  16: [Float32Array, 'getFloat32'],
  64: [Float64Array, 'getFloat64'],
  256: [Int8Array, 'getInt8'],
  512: [Uint16Array, 'getUint16'],
  768: [Uint32Array, 'getUint32'],
};
const MAX_VOXELS = 64_000_000;
export const MAX_IMAGE_BYTES = 320 * 1024 * 1024;
const MM = {1: 1000, 2: 1, 3: 0.001};

// A candidate still needs the user's explicit NLin6Asym registration declaration.
export function canPlace({spaceCode, units}) {
  return [2, 4, 5].includes(spaceCode) && !!MM[units];
}

async function expandGzip(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new Error('too-large');
    }
    parts.push(value);
  }
  const result = new Uint8Array(size);
  let at = 0;
  for (const chunk of parts) {
    result.set(chunk, at);
    at += chunk.length;
  }
  return result;
}

function quaternionAffine(view, little, pixdim) {
  const b = view.getFloat32(256, little),
    c = view.getFloat32(260, little),
    d = view.getFloat32(264, little);
  const a = Math.sqrt(Math.max(0, 1 - (b * b + c * c + d * d)));
  const qfac = pixdim[0] < 0 ? -1 : 1;
  const [dx, dy, dz] = [pixdim[1], pixdim[2], pixdim[3] * qfac];
  return [
    (a * a + b * b - c * c - d * d) * dx,
    2 * (b * c - a * d) * dy,
    2 * (b * d + a * c) * dz,
    view.getFloat32(268, little),
    2 * (b * c + a * d) * dx,
    (a * a + c * c - b * b - d * d) * dy,
    2 * (c * d - a * b) * dz,
    view.getFloat32(272, little),
    2 * (b * d - a * c) * dx,
    2 * (c * d + a * b) * dy,
    (a * a + d * d - c * c - b * b) * dz,
    view.getFloat32(276, little),
    0,
    0,
    0,
    1,
  ];
}

/** Parse one 3-D NIfTI-1 volume. Never silently take a frame from a time series. */
export async function readNifti(input) {
  if ((input.size ?? input.byteLength) > MAX_IMAGE_BYTES) throw new Error('too-large');
  let bytes = new Uint8Array(input instanceof ArrayBuffer ? input : await input.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await expandGzip(bytes);
  if (bytes.byteLength < 352) throw new Error('too-short');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let little = true;
  if (view.getInt32(0, true) !== 348) {
    if (view.getInt32(0, false) !== 348) throw new Error('not-nifti1');
    little = false;
  }
  const magic = String.fromCharCode(bytes[344], bytes[345], bytes[346]);
  if (magic !== 'n+1') throw new Error('not-single-file');
  const shape = [view.getInt16(42, little), view.getInt16(44, little), view.getInt16(46, little)];
  const dimensions = view.getInt16(40, little);
  if (dimensions < 3 || dimensions > 7 || shape.some(n => n < 1)) throw new Error('not-3d');
  for (let axis = 4; axis <= dimensions; axis++) {
    if (view.getInt16(40 + 2 * axis, little) !== 1) throw new Error('not-3d');
  }
  const count = shape[0] * shape[1] * shape[2];
  if (count > MAX_VOXELS) throw new Error('too-large');
  const type = TYPES[view.getInt16(70, little)];
  if (!type) throw new Error('datatype');
  const pixdim = Array.from({length: 4}, (_, n) => view.getFloat32(76 + n * 4, little));
  const offset = view.getFloat32(108, little);
  if (!Number.isInteger(offset) || offset < 352) throw new Error('offset');
  const [Type, getter] = type;
  const size = Type.BYTES_PER_ELEMENT;
  if (view.getInt16(72, little) !== size * 8) throw new Error('datatype');
  if (offset + count * size > bytes.byteLength) throw new Error('truncated');

  let raw;
  if (little) {
    raw = new Type(bytes.buffer.slice(bytes.byteOffset + offset, bytes.byteOffset + offset + count * size));
  } else {
    raw = new Type(count);
    for (let i = 0; i < count; i++) raw[i] = view[getter](offset + i * size, false);
  }
  const slope = view.getFloat32(112, little);
  const intercept = view.getFloat32(116, little);
  let data = raw;
  if (!Number.isFinite(slope) && !Number.isNaN(slope)) throw new Error('scale');
  if (Number.isFinite(slope) && slope !== 0 && !Number.isFinite(intercept)) throw new Error('scale');
  if (Number.isFinite(slope) && slope !== 0 && (slope !== 1 || intercept !== 0)) {
    data = new Float32Array(count);
    for (let i = 0; i < count; i++) data[i] = raw[i] * slope + intercept;
  }

  let affine;
  if (view.getInt16(254, little) > 0) {
    affine = [...Array.from({length: 12}, (_, n) => view.getFloat32(280 + n * 4, little)), 0, 0, 0, 1];
  } else if (view.getInt16(252, little) > 0) {
    affine = quaternionAffine(view, little, pixdim);
  } else {
    throw new Error('no-orientation');
  }
  const sform = view.getInt16(254, little);
  const qform = view.getInt16(252, little);
  const spaceCode = sform > 0 ? sform : qform;
  const units = view.getUint8(123) & 7;
  if (MM[units]) for (let i = 0; i < 12; i++) affine[i] *= MM[units];
  if (!affine.every(Number.isFinite)) throw new Error('no-orientation');
  makeGrid(shape, affine);

  // Label image or continuous map: whole non-negative numbers with few distinct values.
  let min = Infinity,
    max = -Infinity,
    whole = true;
  const distinct = new Set();
  let invalid = 0,
    peakAt = 0,
    peak = 0;
  for (let i = 0; i < count; i++) {
    const value = data[i];
    if (!Number.isFinite(value)) {
      data[i] = 0;
      invalid++;
      continue;
    }
    if (Math.abs(value) > peak) {
      peak = Math.abs(value);
      peakAt = i;
    }
    if (value < min) min = value;
    if (value > max) max = value;
    if (whole) {
      if (value < 0 || value !== Math.floor(value)) whole = false;
      else if (distinct.size <= 4096) distinct.add(value);
    }
  }
  if (!peak || !Number.isFinite(peak)) throw new Error('no-values');
  const isLabels = whole && distinct.size <= 4096 && max <= 65535;
  return {
    shape,
    affine,
    data,
    spaceCode,
    sform,
    qform,
    units,
    invalid,
    peakAt,
    isLabels,
    ids: isLabels ? [...distinct].filter(v => v > 0).sort((a, b) => a - b) : [],
    min,
    max,
  };
}
