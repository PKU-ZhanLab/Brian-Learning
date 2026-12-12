// Downloads: ROI masks as NIfTI-1, tables as CSV, canvases as PNG.
import {REF_GRID} from './grid.js';
import {spacing} from './comparison.js';

export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Minimal single-file NIfTI-1 (uint8) preserving the input grid in millimetres. */
export function maskToNifti(mask, grid = REF_GRID) {
  if (mask.length !== grid.size || !(mask instanceof Uint8Array)) throw new Error('Mask does not match grid');
  const header = new ArrayBuffer(352);
  const view = new DataView(header);
  const {nx, ny, nz, affine} = grid;
  view.setInt32(0, 348, true);
  view.setInt16(40, 3, true);
  view.setInt16(42, nx, true);
  view.setInt16(44, ny, true);
  view.setInt16(46, nz, true);
  view.setInt16(48, 1, true);
  view.setInt16(50, 1, true);
  view.setInt16(52, 1, true);
  view.setInt16(54, 1, true);
  view.setInt16(70, 2, true); // datatype: unsigned char
  view.setInt16(72, 8, true); // bitpix
  view.setFloat32(76, 1, true); // qfac
  spacing(grid).forEach((size, i) => view.setFloat32(80 + 4 * i, size, true));
  view.setFloat32(108, 352, true); // vox_offset
  view.setFloat32(112, 1, true); // scl_slope
  view.setUint8(123, 2); // xyzt_units: millimetres
  view.setInt16(252, 0, true); // qform_code
  view.setInt16(254, 4, true); // sform_code: MNI152
  affine.slice(0, 12).forEach((value, i) => view.setFloat32(280 + 4 * i, value, true));
  const description = 'NeuroAtlas ROI mask, MNI152NLin6Asym';
  for (let i = 0; i < description.length; i++) view.setUint8(148 + i, description.charCodeAt(i));
  view.setUint8(344, 0x6e); // "n+1\0"
  view.setUint8(345, 0x2b);
  view.setUint8(346, 0x31);
  return new Blob([header, mask], {type: 'application/octet-stream'});
}

export function downloadMask(mask, name, grid = REF_GRID) {
  saveBlob(maskToNifti(mask, grid), `${name}.nii`);
}

export function downloadCsv(rows, name) {
  const escape = value => {
    const raw = String(value ?? '');
    const text = typeof value === 'string' && /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const body = rows.map(row => row.map(escape).join(',')).join('\n');
  saveBlob(new Blob(['﻿', body], {type: 'text/csv;charset=utf-8'}), `${name}.csv`);
}
