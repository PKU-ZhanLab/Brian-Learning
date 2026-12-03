// Bring a person's own NIfTI image into the session. Nothing leaves the browser.
import {addAtlasLayer, addLayer, focusRegion, getState, toast} from './store.js';
import {translate} from './i18n.js';
import {registerCustomAtlas} from '../data/registry.js';
import {makeGrid} from '../engine/grid.js';
import {readNifti} from '../engine/nifti.js';

let imported = 0;

export async function importImage(file) {
  const lang = getState().lang;
  try {
    const title = file.name.replace(/\.nii(\.gz)?$/i, '');
    const image = await readNifti(file);
    if (image.isLabels) {
      const single = image.ids.length === 1;
      const atlas = registerCustomAtlas({
        title,
        shape: image.shape,
        affine: image.affine,
        data: image.data,
        ids: image.ids,
        names: id => (single ? title : translate(lang, 'import.region', {id})),
      });
      addAtlasLayer(atlas.id, {layer: {mode: single ? 'outline' : 'fill'}});
      if (single) focusRegion(atlas.id, atlas.regions[0].id);
      toast('imported');
      return;
    }
    const values = Float32Array.from(image.data);
    const peak = Math.max(Math.abs(image.min), Math.abs(image.max)) || 1;
    addLayer({
      id: `map:user-${++imported}`,
      kind: 'map',
      title,
      data: values,
      grid: makeGrid(image.shape, image.affine),
      threshold: Math.round(peak * 0.3 * 10) / 10,
      max: peak,
      opacity: 0.9,
      cmap: 'hot',
      signed: image.min < 0,
      visible: true,
      version: imported,
    });
    toast('imported');
  } catch {
    toast('import-failed');
  }
}
