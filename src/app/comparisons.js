import {downloadCsv, saveBlob} from '../engine/export.js';
import {spacing} from '../engine/comparison.js';
import {regionName, translate, formatPoint} from './i18n.js';

export const letter = i => String.fromCharCode(65 + i);
export const pinTitle = (roi, lang) =>
  roi.type === 'region' ? regionName(roi.region, lang) : translate(lang, 'focus.sphere.title', {r: roi.radius});
export const pinSource = roi =>
  roi.type === 'region' ? roi.atlas.short + ' #' + roi.region.id : formatPoint(roi.center);
export const resolution = grid => {
  const sizes = spacing(grid).map(n => +n.toFixed(3));
  return (new Set(sizes).size === 1 ? sizes[0] : sizes.join(' × ')) + ' mm';
};
export const workerInput = ({type, data, grid, value, center, radius}) => ({type, data, grid, value, center, radius});

function lattice({nx, ny, nz, affine, voxelVolume}) {
  return {shape: [nx, ny, nz], affine, voxelVolume};
}

export function describeResult(rois, answer, sampling, pins) {
  const {grid, sharedGrid, counts, pairs} = answer;
  const inputs = rois.map((roi, i) => ({
    id: letter(i),
    key: roi.key,
    name: pinTitle(roi, 'en'),
    zh: pinTitle(roi, 'zh'),
    atlas: roi.atlas?.id,
    label: roi.region?.id,
    alignment: roi.atlas?.alignment,
    sha256: roi.atlas?.sha256,
    source: roi.atlas?.source,
    citation: roi.atlas?.cite,
    derivation: roi.atlas?.derivation,
    point: roi.anchor,
    radius: roi.radius,
    grid: lattice(roi.grid),
    sourceMm3: roi.mm3,
    sampledVoxels: counts[i],
    sampledMm3: counts[i] * grid.voxelVolume,
  }));
  return {
    schema: 'neuroatlas.overlap/1',
    version: __NEUROATLAS_VERSION__,
    reference: 'MNI152NLin6Asym',
    sampling,
    grid: lattice(grid),
    method: sharedGrid ? 'source' : 'nearest-label/voxel-centre-sphere',
    pins,
    inputs,
    pairs: pairs.map(p => ({...p, sharedMm3: p.both === null ? null : p.both * grid.voxelVolume})),
  };
}

export function exportResult(result, format) {
  if (format === 'json') {
    saveBlob(new Blob([JSON.stringify(result, null, 2)], {type: 'application/json'}), 'neuroatlas-overlap.json');
    return;
  }
  const rows = [
    [
      'A',
      'A_label',
      'B',
      'B_label',
      'reference',
      'method',
      'voxel_mm3',
      'A_voxels',
      'B_voxels',
      'shared_voxels',
      'shared_mm3',
      'dice',
      'jaccard',
    ],
  ];
  for (const {i, j, a, b, both, sharedMm3, dice, jaccard} of result.pairs) {
    const A = result.inputs[i],
      B = result.inputs[j];
    rows.push([
      A.key,
      A.name,
      B.key,
      B.name,
      result.reference,
      result.method,
      result.grid.voxelVolume,
      a,
      b,
      both,
      sharedMm3,
      dice,
      jaccard,
    ]);
  }
  downloadCsv(rows, 'neuroatlas-overlap');
}
