// A small NIfTI-1 reader for images people bring themselves (.nii or .nii.gz).
// The voxel array is kept in file order; the affine does the orienting.
import {gunzip} from '../data/fetch.js';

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
const MAX_VOXELS = 48_000_000;

function quaternionAffine(view, little, pixdim) {
  const b = view.getFloat32(256, little), c = view.getFloat32(260, little), d = view.getFloat32(264, little);
  const a = Math.sqrt(Math.max(0, 1 - (b * b + c * c + d * d)));
  const qfac = pixdim[0] < 0 ? -1 : 1;
  const [dx, dy, dz] = [pixdim[1], pixdim[2], pixdim[3] * qfac];
  return [
    (a * a + b * b - c * c - d * d) * dx, 2 * (b * c - a * d) * dy, 2 * (b * d + a * c) * dz, view.getFloat32(268, little),
    2 * (b * c + a * d) * dx, (a * a + c * c - b * b - d * d) * dy, 2 * (c * d - a * b) * dz, view.getFloat32(272, little),
    2 * (b * d - a * c) * dx, 2 * (c * d + a * b) * dy, (a * a + d * d - c * c - b * b) * dz, view.getFloat32(276, little),
    0, 0, 0, 1,
  ];
}

/** Parse the first volume of a NIfTI-1 file. Throws Error with a short reason. */
export async function readNifti(input) {
  let bytes = new Uint8Array(input instanceof ArrayBuffer ? input : await input.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gunzip(bytes);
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
  if (view.getInt16(40, little) < 3 || shape.some(n => n < 1)) throw new Error('not-3d');
  const count = shape[0] * shape[1] * shape[2];
  if (count > MAX_VOXELS) throw new Error('too-large');
  const type = TYPES[view.getInt16(70, little)];
  if (!type) throw new Error('datatype');
  const pixdim = Array.from({length: 4}, (_, n) => view.getFloat32(76 + n * 4, little));
  const offset = Math.max(352, Math.round(view.getFloat32(108, little)));
  const [Type, getter] = type;
  const size = Type.BYTES_PER_ELEMENT;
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
  if (!affine.every(Number.isFinite)) throw new Error('no-orientation');

  // Label image or continuous map: whole non-negative numbers with few distinct values.
  let min = Infinity, max = -Infinity, whole = true;
  const distinct = new Set();
  for (let i = 0; i < count; i++) {
    const value = data[i];
    if (!Number.isFinite(value)) {
      data = data === raw && !(raw instanceof Float32Array || raw instanceof Float64Array) ? data : Float32Array.from(data, v => (Number.isFinite(v) ? v : 0));
      continue;
    }
    if (value < min) min = value;
    if (value > max) max = value;
    if (whole) {
      if (value < 0 || value !== Math.floor(value)) whole = false;
      else if (distinct.size <= 4096) distinct.add(value);
    }
  }
  const isLabels = whole && distinct.size > 1 && distinct.size <= 4096 && max <= 65535;
  return {shape, affine, data, isLabels, ids: isLabels ? [...distinct].filter(v => v > 0).sort((a, b) => a - b) : [], min, max};
}
