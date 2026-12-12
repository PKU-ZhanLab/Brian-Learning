// No upload and no implicit registration. Parsing, hashing and label indexing
// run off the UI thread. The selected File is retained for exact project export.
import {addAtlasLayer, addLayer, focusRegion, getState, setState, toast} from './store.js';
import {installImages} from '../data/registry.js';
import {MAX_IMAGE_BYTES} from '../engine/nifti.js';
import {imageSize, MAX_LOCAL_BYTES, MAX_IMAGES, prepareImage} from '../engine/localImage.js';

export function loadCandidate(file, name, id, signal, derivation) {
  if (file.size > MAX_IMAGE_BYTES) return Promise.reject(new Error('too-large'));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../engine/image.worker.js', import.meta.url), {type: 'module'});
    const close = () => {
      signal?.removeEventListener('abort', cancel);
      worker.terminate();
    };
    const cancel = () => {
      close();
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    if (signal?.aborted) {
      cancel();
      return;
    }
    signal?.addEventListener('abort', cancel, {once: true});
    worker.onmessage = ({data}) => {
      close();
      if (data.error) reject(new Error(data.error));
      else resolve(data.candidate);
    };
    worker.onerror = () => {
      close();
      reject(new Error('invalid'));
    };
    worker.postMessage({file, name, id, derivation});
  });
}

export function importImage(file, derivation, name) {
  const id = 'user-' + (getState().images.length + 1);
  setState({pendingImage: {file, name: name || file.name, id, derivation}, panel: 'import'});
}

export function acceptImage(candidate, declaration) {
  const {pendingImage, images} = getState();
  if (!pendingImage || pendingImage.id !== candidate.id) throw new Error('invalid');
  const asset = prepareImage(candidate, pendingImage.file, declaration);
  const nextImages = [...images, asset];
  if (nextImages.length > MAX_IMAGES || nextImages.reduce((total, a) => total + imageSize(a), 0) > MAX_LOCAL_BYTES)
    throw new Error('too-large');
  const registry = installImages(nextImages);
  setState(s => ({
    registry,
    atlasTick: s.atlasTick + 1,
    images: nextImages,
    panel: null,
    pendingImage: null,
    unavailableView: null,
  }));
  if (asset.atlas) {
    const single = asset.atlas.regions.length === 1;
    addAtlasLayer(asset.id, {layer: {mode: single ? 'outline' : 'fill'}});
    focusRegion(asset.id, asset.atlas.regions[0].id);
    if (getState().sheet) setState({sheet: 'inspect'});
  } else {
    addLayer(asset.layer);
  }
  toast('imported');
}
