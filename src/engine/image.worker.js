import {inspectImage} from './localImage.js';

self.onmessage = async ({data: {file, name, id, derivation}}) => {
  try {
    const candidate = await inspectImage(await file.arrayBuffer(), name, id, derivation);
    self.postMessage({candidate}, [candidate.image.data.buffer]);
  } catch (error) {
    self.postMessage({error: String(error.message || 'invalid')});
  }
};
