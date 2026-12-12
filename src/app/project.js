import {packProject, restoreAssets, resolveView, validateProject, viewRecord} from '../engine/project.js';
import {saveBlob} from '../engine/export.js';
import {clearRoiCache} from '../engine/roi.js';
import {resetLiterature} from '../engine/metaClient.js';
import {loadAtlas, installImages} from '../data/registry.js';
import {getState, setState, viewState, neededAtlases, resetNavigation, DEFAULT_LAYERS, toast} from './store.js';
import {loadCandidate} from './importImage.js';
import {enableDraft} from './recovery.js';
import {THEMES} from './theme.js';

export async function saveProject() {
  const state = getState();
  const file = await packProject(state);
  const title =
    state.projectName
      .replace(/[^\p{L}\p{N}._ -]+/gu, '-')
      .trim()
      .slice(0, 100) || 'NeuroAtlas';
  saveBlob(file, title + '.neuroatlas');
  if (getState().projectEpoch === state.projectEpoch) setState({dirty: false});
  toast('project-saved');
}

export function saveView(title) {
  const state = getState();
  if (!title.trim() || state.views.length >= 200) return;
  const view = {title: title.trim(), ...viewRecord(state)};
  resolveView(view, state.images, state.registry);
  setState({views: [...state.views, view]});
}

async function loadNeeded(view, signal) {
  await Promise.all(
    neededAtlases(view)
      .filter(id => !id.startsWith('user-'))
      .map(loadAtlas),
  );
  signal?.throwIfAborted();
}

export async function openView(record, signal) {
  const {registry, images} = getState();
  const view = viewState(resolveView(record, images, registry));
  await loadNeeded(view, signal);
  setState(view);
  resetNavigation();
}

// All I/O and validation precede the only state transition.
function replaceProject(view, meta, images) {
  const registry = installImages(images);
  clearRoiCache();
  resetLiterature();
  setState(s => ({
    ...view,
    registry,
    images,
    projectName: meta.name,
    detail: null,
    studyPage: null,
    comparisons: meta.comparisons,
    theme: THEMES.includes(meta.theme) ? meta.theme : s.theme,
    notes: meta.notes,
    reading: meta.reading || [],
    bookmarks: meta.bookmarks || [],
    evidence: meta.evidence,
    views: meta.views,
    pendingImage: null,
    dirty: false,
    projectEpoch: s.projectEpoch + 1,
    atlasTick: s.atlasTick + 1,
  }));
  resetNavigation();
}

export async function openProject(project, signal) {
  const {meta} = project;
  const images = await restoreAssets(project, loadCandidate, signal);
  const view = viewState(validateProject(meta, images, getState().registry));
  await loadNeeded(view, signal);
  replaceProject(view, meta, images);
  if (project.draft) {
    setState({dirty: true});
    enableDraft(project.draft);
  }
  toast('project-opened');
}

export async function newProject(signal) {
  const dk = getState()
    .registry.byId.get('dk')
    .regions.find(r => r.src === 'precentral' && r.hemi === 'L');
  const view = viewState({
    layers: DEFAULT_LAYERS,
    cursor: dk.c,
    focus: {type: 'region', atlasId: 'dk', regionId: dk.id},
  });
  await loadNeeded(view, signal);
  replaceProject(view, {name: 'NeuroAtlas', notes: {}, evidence: [], views: [], comparisons: []}, []);
}
