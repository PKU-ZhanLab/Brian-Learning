// One small store for the whole app. State is replaced, never mutated, so
// selectors can return stored references and React re-renders only on change.
import {useSyncExternalStore} from 'react';
import {decodeUrl, encodeUrl} from './url.js';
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

const prefs = typeof localStorage === 'undefined' ? {} : readPrefs();
const browserLang = typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '') ? 'zh' : 'en';

export const DEFAULT_LAYERS = [
  {id: 'atlas:dk', kind: 'atlas', atlasId: 'dk', visible: true, opacity: 0.85, mode: 'fill'},
  {id: 'atlas:yeo7', kind: 'atlas', atlasId: 'yeo7', visible: true, opacity: 1, mode: 'outline'},
];

const initial = {
  lang: prefs.lang || browserLang,
  // Themes before 5.0 (lightbox, print) fall back to the default morning light.
  theme: THEMES.includes(prefs.theme) ? prefs.theme : DEFAULT_THEME,
  convention: prefs.convention || 'neuro',
  registry: null,
  atlasTick: 0,
  layers: DEFAULT_LAYERS,
  activeAtlas: 'dk',
  cursor: [-38, -22, 56],
  focus: null,
  hover: null,
  layout: 'both',
  glass: null,
  fly: null,
  camera: null,
  pins: [],
  tab: 'function',
  panel: null,
  sheet: null,
  radius: 8,
  toast: null,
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
  state = {...state, ...next};
  for (const subscriber of subscribers) subscriber();
}

export function subscribe(listener) {
  subscribers.add(listener);
  return () => subscribers.delete(listener);
}

export function useStore(selector) {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

// ---- Preferences -----------------------------------------------------------

function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({lang: state.lang, theme: state.theme, convention: state.convention}));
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

export function addAtlasLayer(atlasId, options = {}) {
  loadAtlas(atlasId).catch(() => toast('load-failed'));
  setState(current => {
    const id = atlasLayerId(atlasId);
    if (current.layers.some(layer => layer.id === id)) {
      return {
        layers: current.layers.map(layer => (layer.id === id ? {...layer, visible: true} : layer)),
        activeAtlas: options.activate === false ? current.activeAtlas : atlasId,
      };
    }
    const layer = {id, kind: 'atlas', atlasId, visible: true, opacity: 0.85, mode: 'fill', ...options.layer};
    // New fills go under existing outlines so both stay readable.
    return {layers: [...current.layers, layer], activeAtlas: options.activate === false ? current.activeAtlas : atlasId};
  });
}

export function addLayer(layer) {
  setState(current => ({layers: [...current.layers.filter(existing => existing.id !== layer.id), layer]}));
}

export function removeLayer(id) {
  setState(current => {
    const layers = current.layers.filter(layer => layer.id !== id);
    const removed = current.layers.find(layer => layer.id === id);
    let activeAtlas = current.activeAtlas;
    if (removed?.kind === 'atlas' && removed.atlasId === activeAtlas) {
      const fallback = [...layers].reverse().find(layer => layer.kind === 'atlas');
      activeAtlas = fallback ? fallback.atlasId : activeAtlas;
    }
    return {layers, activeAtlas};
  });
}

export function updateLayer(id, patch) {
  setState(current => ({layers: current.layers.map(layer => (layer.id === id ? {...layer, ...patch} : layer))}));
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
  loadAtlas(atlasId).catch(() => toast('load-failed'));
  setState({activeAtlas: atlasId});
}

// ---- Focus -----------------------------------------------------------------

function pushHistory() {
  if (typeof history === 'undefined') return;
  const hash = encodeUrl(state);
  if (hash !== location.hash) history.pushState(null, '', hash);
}

let replaceTimer = 0;
function replaceHistorySoon() {
  if (typeof history === 'undefined') return;
  clearTimeout(replaceTimer);
  replaceTimer = setTimeout(() => {
    const hash = encodeUrl(state);
    if (hash !== location.hash) history.replaceState(null, '', hash);
  }, 250);
}

export const sameFocus = (a, b) => {
  if (a === b) return true;
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'region') return a.atlasId === b.atlasId && a.regionId === b.regionId;
  if (a.type === 'sphere') return a.radius === b.radius && a.center.every((v, n) => v === b.center[n]);
  if (a.type === 'paper') return a.study === b.study;
  if (a.type === 'term') return a.term === b.term;
  if (a.type === 'layer') return a.layerId === b.layerId;
  return true;
};

export function setFocus(focus, {push = true, tab} = {}) {
  if (sameFocus(focus, state.focus) && !tab) return;
  setState({focus, ...(tab ? {tab} : {}), sheet: state.sheet === 'layers' ? null : state.sheet});
  if (push) pushHistory();
}

/** Region of the active atlas under a point, else a sphere around the point. */
export function focusAt(point) {
  const atlas = getLoadedAtlas(state.activeAtlas);
  const regionId = atlas ? labelAt(atlas, point[0], point[1], point[2]) : 0;
  if (regionId) return {type: 'region', atlasId: atlas.id, regionId};
  return {type: 'sphere', center: point.map(v => Math.round(v)), radius: state.radius};
}

const roundPoint = point => point.map(v => Math.round(v * 10) / 10);

export function setCursor(point, {focus = false, push = false} = {}) {
  const cursor = roundPoint(point);
  if (focus) {
    const target = focusAt(cursor);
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
  loadAtlas(atlasId).catch(() => toast('load-failed'));
  setState({
    focus: {type: 'region', atlasId, regionId},
    ...(moveCursor && region ? {cursor: region.c, fly: {point: region.c, n: ++flights}} : {}),
    ...(tab ? {tab} : {}),
  });
  pushHistory();
}

export function focusSphere(center, radius = state.radius) {
  setState({focus: {type: 'sphere', center: center.map(v => Math.round(v)), radius}, cursor: roundPoint(center), radius, fly: {point: center, n: ++flights}});
  pushHistory();
}

export function focusPaper(study) {
  setState({focus: {type: 'paper', study}});
  pushHistory();
}

export function focusTerm(term) {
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

export const pinKey = pin => (pin.type === 'sphere' ? `s:${pin.center.join(',')}:${pin.radius}` : `r:${pin.atlasId}:${pin.regionId}`);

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

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const decoded = decodeUrl(location.hash);
    // A link is a whole view: anything it does not mention goes back to its default.
    setState({focus: null, pins: [], layout: 'both', tab: 'function', ...decoded});
    for (const layer of state.layers) if (layer.kind === 'atlas') loadAtlas(layer.atlasId).catch(() => {});
  });
}
