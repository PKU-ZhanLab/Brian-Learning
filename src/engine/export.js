// Downloads: ROI masks as NIfTI-1, tables as CSV, canvases as PNG.
import {REF_SHAPE} from './grid.js';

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

/** Minimal single-file NIfTI-1 (uint8) on the 2 mm MNI152 reference grid. */
export function maskToNifti(mask) {
  const header = new ArrayBuffer(352);
  const view = new DataView(header);
  const [nx, ny, nz] = REF_SHAPE;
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
  view.setFloat32(80, 2, true);
  view.setFloat32(84, 2, true);
  view.setFloat32(88, 2, true);
  view.setFloat32(108, 352, true); // vox_offset
  view.setFloat32(112, 1, true); // scl_slope
  view.setUint8(123, 2); // xyzt_units: millimetres
  view.setInt16(252, 0, true); // qform_code
  view.setInt16(254, 4, true); // sform_code: MNI152
  const rows = [[2, 0, 0, -90], [0, 2, 0, -126], [0, 0, 2, -72]];
  rows.forEach((row, r) => row.forEach((value, c) => view.setFloat32(280 + r * 16 + c * 4, value, true)));
  const description = 'NeuroAtlas ROI mask, MNI152NLin6Asym 2mm';
  for (let i = 0; i < description.length; i++) view.setUint8(148 + i, description.charCodeAt(i));
  view.setUint8(344, 0x6e); // "n+1\0"
  view.setUint8(345, 0x2b);
  view.setUint8(346, 0x31);
  return new Blob([header, mask], {type: 'application/octet-stream'});
}

export function downloadMask(mask, name) {
  saveBlob(maskToNifti(mask), `${name}.nii`);
}

export function downloadCsv(rows, name) {
  const escape = value => {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const body = rows.map(row => row.map(escape).join(',')).join('\n');
  saveBlob(new Blob(['﻿', body], {type: 'text/csv;charset=utf-8'}), `${name}.csv`);
}
