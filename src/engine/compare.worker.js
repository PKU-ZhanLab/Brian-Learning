import {compare, intersectionMask, sharedPoint} from './comparison.js';

self.onmessage = ({data: {rois, sampling, grid}}) => {
  try {
    if (grid) {
      const mask = intersectionMask(rois[0], rois[1], grid);
      self.postMessage({mask, point: sharedPoint(mask, grid)}, [mask.buffer]);
    } else self.postMessage(compare(rois, sampling));
  } catch (error) {
    self.postMessage({error: error.message});
  }
};
