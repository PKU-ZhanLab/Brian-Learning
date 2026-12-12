// Promise wrapper around the literature worker. The worker and its 4 MB of
// data load on first use, so people who only browse atlases never pay for it.

import {regionSummary} from '../data/firstView.js';
import {getState} from '../app/store.js';

let worker = null;
let nextId = 1;
const pending = new Map();
const sentRois = [];

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./meta.worker.js', import.meta.url), {type: 'module'});
  worker.onmessage = event => {
    const {id, result, error} = event.data;
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    if (error) entry.reject(new Error(error));
    else entry.resolve(result);
  };
  worker.onerror = event => {
    for (const entry of pending.values()) entry.reject(new Error(event.message || 'Literature worker failed'));
    pending.clear();
    worker.terminate();
    worker = null;
    sentRois.length = 0;
  };
  return worker;
}

function call(method, args) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, {resolve, reject});
    try {
      ensureWorker().postMessage({id, method, args, scope: getState().scope});
    } catch (error) {
      pending.delete(id);
      reject(error);
    }
  });
}

/** The worker keeps recent ROI masks; send the 900 KB mask only when it lacks one. */
async function callWithRoi(method, roi, args = {}) {
  if (!roi.sampledCount) throw new Error('empty-grid');
  const entryKey = getState().scope + ':' + roi.key;
  const known = sentRois.includes(entryKey);
  try {
    const result = await call(method, {...args, key: roi.key, mask: known ? undefined : roi.mask});
    if (!known) {
      sentRois.push(entryKey);
      if (sentRois.length > 8) sentRois.shift();
    }
    return result;
  } catch (error) {
    if (error.message !== 'need-mask') throw error;
    const at = sentRois.indexOf(entryKey);
    if (at >= 0) sentRois.splice(at, 1);
    return call(method, {...args, key: roi.key, mask: roi.mask});
  }
}

export const literatureInfo = () => call('info');
export async function decodeRoi(roi) {
  const scope = getState().scope;
  if (!worker) {
    const result = await regionSummary(roi, scope);
    if (result) return result;
    if (scope !== getState().scope) throw Error('scope-changed');
  }
  return callWithRoi('decode', roi);
}
export const roiPapers = (roi, options) => callWithRoi('roiPapers', roi, options);
export const roiPmids = (roi, options) => callWithRoi('roiPmids', roi, options);
export const termMap = term => call('termMap', {term});
export const termPapers = (term, options) => call('termPapers', {term, ...options});
export const getCitations = ids => call('citations', {ids});
export const getStudy = pmid => call('study', {pmid});
export const searchLiterature = query => call('search', {query});

export function resetLiterature() {
  worker?.terminate();
  worker = null;
  sentRois.length = 0;
  for (const entry of pending.values()) entry.reject(new Error('project-changed'));
  pending.clear();
}
