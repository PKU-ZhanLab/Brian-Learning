import {buildCustomAtlas} from '../data/registry.js';
import {digest} from '../data/integrity.js';
import {readNifti, canPlace} from './nifti.js';
import {indexToWorld, makeGrid} from './grid.js';

export const SPACE = 'MNI152NLin6Asym';
export const MAX_LOCAL_BYTES = 512 * 1024 * 1024;
export const MAX_IMAGES = 16;
export const MAX_LABELS = 1023;

export function thresholdMask(data, value, tail) {
  if (!(value > 0) || !Number.isFinite(value) || !['positive', 'negative', 'both'].includes(tail))
    throw new Error('threshold');
  const mask = new Uint8Array(data.length);
  let count = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    if ((tail !== 'negative' && x >= value) || (tail !== 'positive' && x <= -value)) {
      mask[i] = 1;
      count++;
    }
  }
  if (!count) throw new Error('empty-mask');
  return mask;
}

function inTemplate(grid, index) {
  const [x, y, z] = indexToWorld(grid, index);
  return x >= -91 && x <= 90 && y >= -126 && y <= 91 && z >= -72 && z <= 109;
}

export async function inspectImage(bytes, name, id, derivation) {
  const sha256 = await digest(bytes);
  const image = await readNifti(bytes);
  if (derivation) {
    image.data = thresholdMask(image.data, derivation.threshold, derivation.tail);
    image.isLabels = true;
    image.ids = [1];
    image.min = 0;
    image.max = 1;
    image.peakAt = image.data.indexOf(1);
  }
  const title = name.replace(/\.nii(\.gz)?$/i, '') || 'NIfTI';
  const {shape, affine, data, peakAt, ids} = image;
  const grid = makeGrid(shape, affine);
  let intersects = inTemplate(grid, peakAt);
  if (!intersects && canPlace(image)) {
    for (let i = 0; i < data.length; i++) {
      if (data[i] && inTemplate(grid, i)) {
        intersects = true;
        break;
      }
    }
  }
  const eligible = canPlace(image) && intersects;
  const labels = image.isLabels && ids.length > 0 && ids.length <= MAX_LABELS;
  let atlas = null;
  if (eligible && labels) {
    atlas = buildCustomAtlas({
      id,
      title,
      shape,
      affine,
      data,
      ids,
      sha256,
      names: n => (ids.length === 1 ? title : '#' + n),
    });
    if (ids.length > 1) for (const region of atlas.regions) region.zh = '标签 ' + region.id;
    // Label values up to 65535 are represented exactly in this smaller array.
    image.data = atlas.data;
  } else if (eligible && !(data instanceof Float32Array)) {
    image.data = Float32Array.from(data);
    if (!image.data.every(Number.isFinite)) throw new Error('scale');
  }
  return {id, name, title, sha256, derivation, grid, image, atlas, eligible};
}

export function prepareImage(candidate, file, declaration) {
  const {id, name, sha256, title, atlas, grid, image, eligible, derivation} = candidate;
  const {kind, source, space, confirmed} = declaration;
  if (!eligible || space !== SPACE || confirmed !== true || !['labels', 'map'].includes(kind)) throw new Error('space');
  if (typeof source !== 'string' || source.length > 500 || (image.spaceCode !== 4 && !source.trim()))
    throw new Error('source');
  const common = {
    id,
    file,
    name,
    sha256,
    declaration: {kind, source, space, confirmed},
    derivation,
    spaceCode: image.spaceCode,
    units: image.units,
  };
  if (kind === 'labels') {
    if (!atlas) throw new Error('datatype');
    atlas.source = source;
    atlas.derivation = derivation;
    return {...common, atlas};
  }
  const peak = Math.max(Math.abs(image.min), Math.abs(image.max));
  const data = image.data instanceof Float32Array ? image.data : Float32Array.from(image.data);
  const layer = {
    id: 'map:' + id,
    kind: 'map',
    title,
    data,
    grid,
    threshold: Number((peak * 0.3).toPrecision(4)),
    max: peak,
    opacity: 0.9,
    cmap: 'hot',
    signed: image.min < 0,
    visible: true,
    version: sha256,
  };
  return {...common, layer};
}

export function imageSize(asset) {
  return Math.max(asset.file.size, asset.atlas?.data.byteLength || asset.layer.data.byteLength);
}
