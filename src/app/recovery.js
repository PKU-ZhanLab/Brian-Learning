import {getState, setState, subscribe, toast} from './store.js';
import {listDrafts, writeDraft, deleteDraft} from '../engine/drafts.js';
const fields = [
  'projectName',
  'views',
  'evidence',
  'notes',
  'reading',
  'bookmarks',
  'comparisons',
  'images',
  'theme',
  'focus',
  'activeAtlas',
  'layers',
  'cursor',
  'camera',
  'pins',
  'sampling',
  'plane',
  'lang',
  'layout',
  'scope',
  'glass',
  'parts',
  'inflated',
  'spread',
  'cerebellum',
  'paperFilters',
  'tab',
  'convention',
  'pair',
];
let session = null,
  timer,
  refreshCount = 0;
const stateFor = (phase, record = null) => setState({draftStatus: {phase, record}});
export async function refreshDrafts() {
  const tick = ++refreshCount;
  try {
    const records = await listDrafts();
    if (tick === refreshCount) setState({drafts: records, draftsUnavailable: false});
  } catch {
    if (tick === refreshCount) setState({draftsUnavailable: true});
  }
}
export function pauseDraft() {
  clearTimeout(timer);
  session = null;
  stateFor('off');
}
export function enableDraft(from = null) {
  const s = getState();
  if (!s.bootReady || s.unavailableView || !globalThis.crypto?.randomUUID) {
    stateFor('unavailable');
    return;
  }
  session = {
    record: from || {id: crypto.randomUUID(), revision: 0},
    epoch: s.projectEpoch,
    writing: false,
    pending: true,
  };
  stateFor('saving', session.record);
  flush();
}
async function flush() {
  clearTimeout(timer);
  const active = session;
  if (!active || active.writing || !active.pending) return;
  active.writing = true;
  try {
    while (active === session && active.pending) {
      active.pending = false;
      const s = getState();
      if (s.projectEpoch !== active.epoch || s.unavailableView) {
        pauseDraft();
        return;
      }
      const record = await writeDraft(active.record, s);
      active.record = record;
      if (active === session && !active.pending) stateFor('saved', record);
      await refreshDrafts();
    }
  } catch (e) {
    if (session === active) {
      session = null;
      stateFor(e.message === 'conflict' ? 'conflict' : 'failed');
      if (getState().panel !== 'project') toast('autosave-stopped');
      await refreshDrafts();
    }
  } finally {
    active.writing = false;
  }
}
export async function forgetDraft(record) {
  if (session?.record.id === record.id) pauseDraft();
  try {
    await deleteDraft(record);
  } finally {
    await refreshDrafts();
  }
}

export function observeRecovery() {
  let last = getState();
  const stop = subscribe(() => {
    const s = getState(),
      prev = last;
    last = s;
    if (!session) return;
    if (s.projectEpoch !== session.epoch) {
      pauseDraft();
      return;
    }
    if (!fields.some(k => prev[k] !== s[k])) return;
    session.pending = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 550);
    if (s.draftStatus?.phase !== 'saving') stateFor('saving', session.record);
  });
  const visibility = () => {
    if (document.hidden) flush();
    else refreshDrafts();
  };
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', flush);
  refreshDrafts();
  return () => {
    stop();
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', flush);
  };
}
