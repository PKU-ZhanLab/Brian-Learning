// One small store for the whole app. State is replaced, never mutated, so
// selectors can return stored references and React re-renders only on change.
import {countActions} from './usage.js';
import {useSyncExternalStore} from 'react';
import {decodeUrl, encodeUrl, checkView, isPrivateView} from './url.js';
import {DEFAULT_THEME, THEMES} from './theme.js';
import {getLoadedAtlas, labelAt, loadAtlas} from '../data/registry.js';

const PREFS_KEY = 'neuroatlas.prefs.v5';

function readPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}

const prefs = readPrefs() || {};
const requestedLang = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('lang');
const browserLang = typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '') ? 'zh' : 'en';

export const DEFAULT_LAYERS = [
  {id: 'atlas:dk', kind: 'atlas', atlasId: 'dk', visible: true, opacity: 0.78, mode: 'fill'},
  {id: 'atlas:yeo7', kind: 'atlas', atlasId: 'yeo7', visible: false, opacity: 0.85, mode: 'outline'},
];

const initial = {
  lang: [requestedLang, prefs.lang].find(v => v === 'zh' || v === 'en') || browserLang,
  // Themes before 5.0 (lightbox, print) fall back to the default morning light.
  theme: THEMES.includes(prefs.theme) ? prefs.theme : DEFAULT_THEME,
  convention: prefs.convention === 'radio' ? 'radio' : 'neuro',
  registry: null,
  atlasTick: 0,
  layers: DEFAULT_LAYERS,
  activeAtlas: 'dk',
  cursor: [-38, -22, 56],
  focus: null,
  hover: null,
  layout: 'both',
  glass: null,
  parts: null,
  inflated: false,
  spread: false,
  cerebellum: null,
  paperFilters: null,
  fly: null,
  camera: null,
  pins: [],
  comparisons: [],
  sampling: 'auto',
  pair: null,
  intersection: null,
  scope: 'reported',
  tab: 'function',
  panel: null,
  concept: null,
  conceptReturn: null,
  sheet: null,
  radius: 8,
  toast: null,
  plane: 'axial',
  templateRetry: 0,
  failedAtlases: [],
  images: [],
  reading: [],
  bookmarks: [],
  projectName: 'NeuroAtlas',
  evidence: [],
  notes: {},
  views: [],
  dirty: false,
  projectEpoch: 0,
  viewEpoch: 0,
};

let state = {...initial, ...decodeUrl(typeof location === 'undefined' ? '' : location.hash)};
const subscribers = new Set();

export const getState = () => state;

export function setState(patch) {
  const next = typeof patch === 'function' ? patch(state) : patch;
  if (!next) return;
  let changed = false;
  for (const key in next) {
    if (next[key] !== state[key]) {
      changed = true;
      break;
    }
  }
  if (!changed) return;
  const previous = state;
  state = {...state, ...next};
  if (
    state.parts &&
    (pickingAtlas() !== state.parts.atlasId ||
      state.spread ||
      state.inflated ||
      ['paper', 'studies'].includes(state.focus?.type))
  )
    state.parts = null;
  if (state.focus !== previous.focus && !sameFocus(previous.focus, state.focus)) {
    if (!('overlay' in next)) state.overlay = null;
    if (!('paperFilters' in next)) state.paperFilters = null;
    if (state.glass === false && !('glass' in next)) state.glass = null;
    if (!('unavailableView' in next)) state.unavailableView = null;
  }
  if (state.focus?.type !== 'compare' || state.pins !== previous.pins || state.sampling !== previous.sampling) {
    if (!('pair' in next)) state.pair = null;
    state.intersection = null;
  }
  if (
    !('dirty' in next) &&
    ['images', 'comparisons', 'notes', 'views', 'evidence', 'projectName', 'reading', 'bookmarks'].some(
      k => previous[k] !== state[k],
    )
  )
    state.dirty = true;
  if (
    state.registry &&
    [
      'layers',
      'activeAtlas',
      'sampling',
      'scope',
      'lang',
      'plane',
      'convention',
      'glass',
      'parts',
      'inflated',
      'spread',
      'cerebellum',
    ].some(k => previous[k] !== state[k])
  )
    replaceHistorySoon();
  countActions(previous, state);
  for (const subscriber of subscribers) subscriber();
}

export function subscribe(listener) {
  subscribers.add(listener);
  return () => subscribers.delete(listener);
}

export function useStore(selector) {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state),
  );
}

// ---- Preferences -----------------------------------------------------------

function savePrefs() {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({lang: state.lang, theme: state.theme, convention: state.convention}),
    );
  } catch {
    /* private mode: preferences simply do not persist */
  }
}

export function setLang(lang) {
  setState({lang});
  savePrefs();
}

export function setTheme(theme) {
  setState({theme});
  savePrefs();
}

export function setConvention(convention) {
  setState({convention});
  savePrefs();
}

// ---- Layers ----------------------------------------------------------------

export const atlasLayerId = atlasId => `atlas:${atlasId}`;

function reportMissingAtlas(id) {
  setState(current => ({failedAtlases: [...new Set([...current.failedAtlases, id])]}));
  toast('load-failed');
}

export function addAtlasLayer(atlasId, options = {}) {
  loadAtlas(atlasId).catch(() => reportMissingAtlas(atlasId));
  setState(current => {
    const id = atlasLayerId(atlasId);
    if (current.layers.some(layer => layer.id === id)) {
      return {
        layers: current.layers.map(layer =>
          layer.id === id ? {...layer, visible: true, opacity: layer.opacity || 0.85} : layer,
        ),
        activeAtlas: options.activate === false ? current.activeAtlas : atlasId,
      };
    }
    const layer = {id, kind: 'atlas', atlasId, visible: true, opacity: 0.85, mode: 'fill', ...options.layer};
    // New fills go under existing outlines so both stay readable.
    return {
      layers: [...current.layers, layer],
      activeAtlas: options.activate === false ? current.activeAtlas : atlasId,
    };
  });
}

export function addLayer(layer) {
  setState(current => {
    const layers = current.layers.filter(existing => existing.id !== layer.id);
    const view = (layer.id === 'map:term' || layer.id === 'points:paper') && current.overlay;
    if (!view) return {layers: [...layers, layer]};
    const {index, threshold, opacity, visible} = view;
    const cutoff = threshold != null && layer.kind === 'map' && threshold <= layer.max ? {threshold} : {};
    layers.splice(index, 0, {...layer, ...cutoff, opacity, visible});
    return {layers, overlay: null};
  });
}

/** Coordinate hits use the visible atlas. Selecting from the catalogue may
 * still inspect a hidden layer, with a separate action to reveal it. */
export function pickingAtlas(layers = state.layers, active = state.activeAtlas) {
  const candidates = layers.filter(layer => layer.kind === 'atlas' && layer.visible && layer.opacity > 0);
  return (candidates.find(layer => layer.atlasId === active) || candidates.at(-1))?.atlasId;
}

export function removeLayer(id) {
  setState(current => {
    const layers = current.layers.filter(layer => layer.id !== id);
    const removed = current.layers.find(layer => layer.id === id);
    let activeAtlas = current.activeAtlas;
    if (removed?.kind === 'atlas' && removed.atlasId === activeAtlas) {
      const fallback =
        [...layers].reverse().find(layer => layer.kind === 'atlas' && layer.visible && layer.opacity > 0) ||
        layers.find(layer => layer.kind === 'atlas');
      activeAtlas = fallback ? fallback.atlasId : activeAtlas;
    }
    return {layers, activeAtlas};
  });
}

export function updateLayer(id, patch) {
  setState(current => {
    const layers = current.layers.map(layer => (layer.id === id ? {...layer, ...patch} : layer));
    const activeAtlas = pickingAtlas(layers, current.activeAtlas) || current.activeAtlas;
    return {layers, activeAtlas};
  });
}

/** Move a layer one step towards the top (+1) or bottom (-1) of the stack. */
export function moveLayer(id, direction) {
  setState(current => {
    const from = current.layers.findIndex(layer => layer.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= current.layers.length) return null;
    const layers = [...current.layers];
    [layers[from], layers[to]] = [layers[to], layers[from]];
    return {layers};
  });
}

export function setActiveAtlas(atlasId) {
  loadAtlas(atlasId)
    .then(() => {
      if (state.activeAtlas === atlasId && state.focus?.type === 'region') {
        const target = focusAt(state.cursor, atlasId);
        if (target?.type === 'region') setFocus(target);
      }
    })
    .catch(() => reportMissingAtlas(atlasId));
  setState({
    activeAtlas: atlasId,
    layers: state.layers.map(l => (l.atlasId === atlasId ? {...l, visible: true, opacity: l.opacity || 0.85} : l)),
  });
}

// ---- Focus -----------------------------------------------------------------

function pushHistory() {
  if (typeof history === 'undefined') return;
  clearTimeout(replaceTimer);
  const hash = encodeUrl(state);
  if (hash !== location.hash || isPrivateView(state))
    history.pushState({...historyToken(), priorSelection: true}, '', hash);
}

let replaceTimer = 0;
function replaceHistorySoon() {
  if (typeof history === 'undefined') return;
  clearTimeout(replaceTimer);
  replaceTimer = setTimeout(flushHistory, 250);
}

function flushHistory() {
  if (typeof history === 'undefined') return;
  clearTimeout(replaceTimer);
  replaceTimer = 0;
  const hash = encodeUrl(state);
  if (hash !== location.hash || isPrivateView(state)) {
    history.replaceState({...historyToken(), priorSelection: !!history.state?.priorSelection}, '', hash);
  }
}

// A shared paper or map may be the very first entry in this tab.
export function returnFromDetail() {
  if (history.state?.priorSelection) history.back();
  else {
    setCursor(state.cursor, {focus: true});
    flushHistory();
  }
}

export const sameFocus = (a, b) => {
  if (a === b) return true;
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'region') return a.atlasId === b.atlasId && a.regionId === b.regionId;
  if (a.type === 'sphere') return a.radius === b.radius && a.center.every((v, n) => v === b.center[n]);
  if (a.type === 'studies') return a.ids.join(',') === b.ids.join(',');
  if (a.type === 'paper') return a.study === b.study;
  if (a.type === 'term') return a.term === b.term;
  if (a.type === 'sources') return a.id === b.id;
  if (a.type === 'layer') return a.layerId === b.layerId;
  return true;
};

export function setFocus(focus, {push = true, tab} = {}) {
  if (sameFocus(focus, state.focus) && !tab) return;
  setState({focus, ...(tab ? {tab} : {}), sheet: state.sheet === 'layers' ? 'inspect' : state.sheet});
  if (push) pushHistory();
}

/** Region of the active atlas under a point, else a sphere around the point. */
export function focusAt(point, atlasId = pickingAtlas()) {
  const atlas = getLoadedAtlas(atlasId);
  const regionId = atlas ? labelAt(atlas, point[0], point[1], point[2]) : 0;
  if (regionId) return {type: 'region', atlasId: atlas.id, regionId};
  return atlas || !atlasId ? {type: 'sphere', center: roundPoint(point), radius: state.radius} : null;
}

const roundPoint = point => point.map(v => Math.round(v * 10) / 10);

export function setCursor(point, {focus = false, push = false, surfaceFocus} = {}) {
  const cursor = roundPoint(point);
  if (focus) {
    const target = surfaceFocus || focusAt(cursor);
    setState({cursor, focus: target});
    if (push) pushHistory();
    else replaceHistorySoon();
    return;
  }
  setState({cursor});
  replaceHistorySoon();
}

let flights = 0;

export function focusRegion(atlasId, regionId, {moveCursor = true, tab} = {}) {
  const registry = state.registry;
  const region = registry?.byId.get(atlasId)?.byId.get(regionId);
  loadAtlas(atlasId).catch(() => reportMissingAtlas(atlasId));
  setState({
    focus: {type: 'region', atlasId, regionId},
    sheet: state.sheet === 'layers' ? 'inspect' : state.sheet,
    ...(moveCursor && region ? {cursor: region.c, fly: {point: region.c, n: ++flights}} : {}),
    ...(tab ? {tab} : {}),
  });
  pushHistory();
}

export function focusSphere(center, radius = state.radius) {
  setState({
    focus: {type: 'sphere', center: roundPoint(center), radius},
    cursor: roundPoint(center),
    radius,
    fly: {point: center, n: ++flights},
  });
  pushHistory();
}

export function focusPaper(study) {
  flushHistory();
  setState({focus: {type: 'paper', study}});
  pushHistory();
}

export function focusTerm(term) {
  flushHistory();
  setState({focus: {type: 'term', term}});
  pushHistory();
}

export function setHover(hover) {
  const current = state.hover;
  if (current === hover) return;
  if (current && hover && current.atlasId === hover.atlasId && current.regionId === hover.regionId) return;
  setState({hover});
}

// ---- Pins ------------------------------------------------------------------

export const pinKey = pin =>
  pin.type === 'sphere' ? `s:${pin.center.join(',')}:${pin.radius}` : `r:${pin.atlasId}:${pin.regionId}`;

export function togglePin(pin) {
  setState(current => {
    const key = pinKey(pin);
    const exists = current.pins.some(existing => pinKey(existing) === key);
    if (!exists && current.pins.length >= 8) {
      queueMicrotask(() => toast('pin-limit'));
      return null;
    }
    return {pins: exists ? current.pins.filter(existing => pinKey(existing) !== key) : [...current.pins, pin]};
  });
  replaceHistorySoon();
}

// ---- Misc ------------------------------------------------------------------

let toastTimer = 0;
export function toast(message) {
  setState({toast: {message, at: Date.now()}});
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => setState({toast: null}), 3200);
}

export function setView(patch) {
  setState(patch);
  replaceHistorySoon();
}

export function syncUrlSoon() {
  replaceHistorySoon();
}

// No local files or coordinates in browser history. This tab alone can
// resolve the token, and all tokens expire when another project opens.
let sequence = 0;
const privateHistory = new Map();
function historyToken() {
  if (!isPrivateView(state) || state.unavailableView) return null;
  const id = ++sequence;
  const maps = state.layers.flatMap((l, index) =>
    l.id.startsWith('map:user-')
      ? [{index, id: l.id, opacity: l.opacity, threshold: l.threshold, visible: l.visible}]
      : [],
  );
  privateHistory.set(id, {hash: encodeUrl(state, {project: true}), maps});
  if (privateHistory.size > 100) privateHistory.delete(privateHistory.keys().next().value);
  return {neuroatlas: id};
}

export function resetNavigation() {
  privateHistory.clear();
  clearTimeout(replaceTimer);
  history.replaceState(historyToken(), '', encodeUrl(state));
}

export function viewState(view) {
  return {
    focus: null,
    pins: [],
    pair: null,
    intersection: null,
    layers: DEFAULT_LAYERS,
    activeAtlas: 'dk',
    layout: 'both',
    glass: null,
    parts: null,
    inflated: false,
    spread: false,
    cerebellum: null,
    paperFilters: null,
    tab: 'function',
    overlay: null,
    sampling: 'auto',
    scope: 'reported',
    camera: null,
    plane: 'axial',
    hover: null,
    cursor: initial.cursor,
    radius: view.focus?.radius || 8,
    fly: null,
    unavailableView: null,
    sheet: null,
    panel: null,
    concept: null,
    conceptReturn: null,
    lesson: null,
    viewEpoch: state.viewEpoch + 1,
    ...view,
  };
}

export function neededAtlases(view) {
  const ids = new Set([view.activeAtlas]);
  for (const l of view.layers) if (l.kind === 'atlas') ids.add(l.atlasId);
  if (view.focus?.type === 'region') ids.add(view.focus.atlasId);
  for (const pin of view.pins) if (pin.atlasId) ids.add(pin.atlasId);
  return [...ids];
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', event => {
    if (!state.dirty && state.draftStatus?.phase !== 'saving') return;
    event.preventDefault();
    event.returnValue = true;
  });
  window.addEventListener('popstate', async event => {
    clearTimeout(replaceTimer);
    if (!state.registry) return;
    const local = location.hash === '#local=1' && privateHistory.get(event.state?.neuroatlas);
    const decoded = local ? decodeUrl(local.hash, {project: true}) : decodeUrl(location.hash);
    if (local) {
      for (const map of local.maps) {
        const asset = state.images.find(image => image.layer?.id === map.id);
        if (asset) decoded.layers.splice(map.index, 0, {...asset.layer, ...map});
        else decoded.unavailableView = 'local';
      }
    }
    const unavailableView = checkView(decoded, state.registry);
    const next = viewState(unavailableView ? {unavailableView} : decoded);
    const url = location.href;
    try {
      await Promise.all(neededAtlases(next).map(loadAtlas));
      if (url !== location.href) return;
      if (!next.focus && !unavailableView) {
        const start = state.registry.byId.get('dk').regions.find(r => r.src === 'precentral' && r.hemi === 'L');
        if (!location.hash && start) {
          next.focus = {type: 'region', atlasId: 'dk', regionId: start.id};
          next.cursor = start.c;
        } else next.focus = focusAt(next.cursor, pickingAtlas(next.layers, next.activeAtlas) ?? null);
      }
      setState(next);
    } catch {
      toast('load-failed');
    }
  });
}
