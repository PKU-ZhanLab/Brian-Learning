// A public URL only describes reproducible inputs. Private files belong to a project.
//   #c=-38,-22,56 & l=dk~f~85,yeo7~o~100 & a=dk & f=r~dk~23 & v=both & g=1 & p=...

import {functionBit} from '../engine/paperFilters.js';
function paperSettings({topic = '', sort = 'relevant', era = ''} = {}, term = false) {
  if (
    (topic && (!functionBit(topic) || term)) ||
    !['relevant', 'citations', 'year', 'oldest', ...(term ? [] : ['peaks'])].includes(sort) ||
    !['', 'early', '2000s', 'late'].includes(era)
  )
    return null;
  if (!topic && !era && sort === 'relevant') return null;
  return {topic, sort, era};
}
const MODE_CODE = {fill: 'f', outline: 'o', both: 'b'};
const CODE_MODE = {f: 'fill', o: 'outline', b: 'both'};

function encodeFocus(focus) {
  if (!focus) return '';
  if (focus.type === 'region') return `r~${focus.atlasId}~${focus.regionId}`;
  if (focus.type === 'sphere') return `s~${focus.center.join('~')}~${focus.radius}`;
  if (focus.type === 'studies') return 'm~' + focus.ids.join('~');
  if (focus.type === 'paper') return `p~${focus.study}`;
  if (focus.type === 'term') return `t~${encodeURIComponent(focus.term)}`;
  if (focus.type === 'sources') return 'e~' + focus.id;
  if (focus.type === 'compare') return 'c';
  return '';
}

function decodeFocus(text) {
  if (!text) return null;
  const parts = text.split('~');
  if (parts[0] === 'r' && parts.length === 3 && /^[a-z0-9-]{1,64}$/.test(parts[1]) && /^[1-9]\d{0,5}$/.test(parts[2])) {
    return {type: 'region', atlasId: parts[1], regionId: Number(parts[2])};
  }
  if (parts[0] === 's' && parts.length === 5) {
    const numbers = parts.slice(1).map(Number);
    if (
      parts.slice(1).every(s => s.trim()) &&
      numbers.every(Number.isFinite) &&
      numbers.slice(0, 3).every(v => Math.abs(v) <= 130) &&
      numbers[3] >= 2 &&
      numbers[3] <= 40
    ) {
      return {type: 'sphere', center: numbers.slice(0, 3), radius: numbers[3]};
    }
    return null;
  }
  if (
    parts[0] === 'm' &&
    parts.length >= 3 &&
    parts.length <= 4 &&
    parts.slice(1).every(v => /^[1-9]\d{0,9}$/.test(v)) &&
    new Set(parts).size === parts.length
  )
    return {type: 'studies', ids: parts.slice(1).map(Number)};
  if (parts[0] === 'p' && /^\d+$/.test(parts[1] || '')) return {type: 'paper', study: Number(parts[1])};
  if (parts[0] === 't' && parts[1] && text.length < 512) {
    try {
      const term = decodeURIComponent(parts.slice(1).join('~'));
      if (term.trim()) return {type: 'term', term};
    } catch {
      return null;
    }
  }
  if (parts[0] === 'e' && /^[a-z0-9-]{1,64}$/.test(parts[1])) return {type: 'sources', id: parts[1]};
  if (parts[0] === 'c') return {type: 'compare'};
  return null;
}

export const isPrivateView = state =>
  !!(
    state.unavailableView === 'local' ||
    state.activeAtlas?.startsWith('user-') ||
    state.focus?.atlasId?.startsWith('user-') ||
    state.pins?.some(p => p.atlasId?.startsWith('user-')) ||
    state.layers?.some(l => l.atlasId?.startsWith('user-') || l.id?.startsWith('map:user-'))
  );

export function overlayForView(state) {
  const {focus, layers} = state;
  if (!['term', 'paper', 'studies'].includes(focus?.type)) return;
  const id = focus.type === 'term' ? 'map:term' : 'points:paper';
  const index = layers.findIndex(l => l.id === id && l.version === (focus.term ?? focus.study ?? focus.ids?.join(',')));
  if (index < 0) return state.overlay;
  const {threshold, visible, opacity} = layers[index];
  return {index, visible, opacity, threshold};
}

export function encodeUrl(state, {project = false} = {}) {
  if (!project && isPrivateView(state)) return '#local=1';
  if (state.unavailableView) return '#missing=1';
  const params = [];
  params.push(`c=${state.cursor.map(v => Math.round(v * 10) / 10).join(',')}`);
  const atlasLayers = state.layers.filter(layer => layer.kind === 'atlas');
  params.push(
    `l=${atlasLayers
      .map(
        layer =>
          `${layer.atlasId}~${MODE_CODE[layer.mode] || 'f'}~${Math.round(layer.opacity * 100)}${layer.visible ? '' : '~h'}`,
      )
      .join(',')}`,
  );
  params.push(`a=${state.activeAtlas}`);
  const focus = encodeFocus(state.focus);
  if (focus) params.push(`f=${focus}`);
  if (state.layout !== 'both') params.push(`v=${state.layout}`);
  if (state.parts) params.push('parts=' + [state.parts.atlasId, state.parts.gap, ...state.parts.hidden].join('~'));
  if (state.inflated) params.push('inflated=1');
  if (state.spread) params.push('medial=1');
  if (state.cerebellum != null) params.push(state.cerebellum ? 'cb=1' : 'cb=0');
  if (state.glass != null) params.push(state.glass ? 'g=1' : 'g=0');
  if (state.convention) params.push('d=' + state.convention);
  if (state.scope === 'explore') params.push('scope=explore');
  if (state.lang) params.push('lang=' + state.lang);
  if (['1', '2'].includes(state.sampling)) params.push('grid=' + state.sampling);
  if (state.plane) params.push('plane=' + state.plane);
  const overlay = overlayForView(state);
  if (overlay)
    params.push('o=' + [overlay.index, overlay.threshold ?? '', overlay.opacity, Number(overlay.visible)].join('~'));
  if (state.pins.length)
    params.push(`p=${state.pins.map(pin => encodeFocus(pin.type ? pin : {type: 'region', ...pin})).join(',')}`);
  if (state.tab && state.tab !== 'function') params.push(`tab=${state.tab}`);
  if (state.focus?.type === 'compare' && state.pair) params.push('pair=' + state.pair.join(','));
  const filters = paperSettings(state.paperFilters || {}, state.focus?.type === 'term');
  if (filters) params.push('papers=' + [filters.topic, filters.sort, filters.era].join('~'));
  if (state.camera) params.push(`cam=${state.camera.join(',')}`);
  return `#${params.join('&')}`;
}

export function decodeUrl(hash, {project = false} = {}) {
  const out = {};
  if (!hash || hash.length < 2) return out;
  if (hash.length > 8192) return {unavailableView: 'invalid'};
  const params = new Map(
    hash
      .slice(1)
      .split('&')
      .map(part => {
        const at = part.indexOf('=');
        return at < 0 ? [part, ''] : [part.slice(0, at), part.slice(at + 1)];
      }),
  );
  if (params.has('local')) return {unavailableView: 'local'};
  if (params.has('missing')) return {unavailableView: 'invalid'};
  const cursor = (params.get('c') || '').split(',').map(Number);
  if (cursor.length === 3 && cursor.every(Number.isFinite) && cursor.every(v => Math.abs(v) < 200)) out.cursor = cursor;
  if (params.has('l')) {
    const layers = [];
    for (const item of params.get('l').split(',')) {
      const [atlasId, mode, opacity, hidden] = item.split('~');
      if (!/^[a-z0-9-]{1,64}$/.test(atlasId || '') || layers.some(l => l.atlasId === atlasId) || layers.length >= 64)
        continue;
      const value = Number(opacity);
      layers.push({
        id: `atlas:${atlasId}`,
        kind: 'atlas',
        atlasId,
        visible: hidden !== 'h',
        opacity: Number.isFinite(value) ? Math.min(1, Math.max(0, value / 100)) : 0.85,
        mode: CODE_MODE[mode] || 'fill',
      });
    }
    out.layers = layers;
  }
  if (/^[a-z0-9-]+$/.test(params.get('a') || '')) out.activeAtlas = params.get('a');
  const focus = decodeFocus(params.get('f'));
  if (focus) out.focus = focus;
  if (['3d', 'slices', 'both'].includes(params.get('v'))) out.layout = params.get('v');
  const parts = params.get('parts');
  if (parts) {
    if (!/^[a-z0-9-]{1,64}~(?:100|[0-9]{1,2})(?:~[1-9][0-9]{0,5}){0,4096}$/.test(parts))
      return {unavailableView: 'invalid'};
    const [atlasId, gap, ...ids] = parts.split('~');
    out.parts = {atlasId, gap: Number(gap), hidden: ids.map(Number)};
  }
  if (params.get('inflated') === '1') out.inflated = true;
  if (params.get('medial') === '1') out.spread = true;
  if (['0', '1'].includes(params.get('cb'))) out.cerebellum = params.get('cb') === '1';
  out.glass = params.get('g') === '1' ? true : params.get('g') === '0' ? false : null;
  if (['neuro', 'radio'].includes(params.get('d'))) out.convention = params.get('d');
  if (params.get('scope') === 'explore') out.scope = 'explore';
  if (['en', 'zh'].includes(params.get('lang'))) out.lang = params.get('lang');
  if (['1', '2'].includes(params.get('grid'))) out.sampling = params.get('grid');
  if (['axial', 'sagittal', 'coronal'].includes(params.get('plane'))) out.plane = params.get('plane');
  if (params.has('o') && ['term', 'paper', 'studies'].includes(focus?.type)) {
    const [i, z, a, v] = params.get('o').split('~');
    const index = Number(i),
      opacity = Number(a),
      threshold = z === '' ? undefined : Number(z);
    if (
      Number.isInteger(index) &&
      index >= 0 &&
      index < 65 &&
      opacity >= 0 &&
      opacity <= 1 &&
      (threshold === undefined || (threshold >= 0 && threshold < 1000)) &&
      ['1', '0'].includes(v)
    ) {
      out.overlay = {index, threshold, opacity, visible: v === '1'};
    }
  }
  if (params.has('p')) {
    out.pins = params
      .get('p')
      .split(',')
      .map(decodeFocus)
      .filter(pin => pin && (pin.type === 'region' || pin.type === 'sphere'))
      .filter((pin, n, pins) => pins.findIndex(p => encodeFocus(p) === encodeFocus(pin)) === n)
      .slice(0, 8);
  }
  if (['function', 'papers', 'overlap', 'notes'].includes(params.get('tab'))) out.tab = params.get('tab');
  if (out.focus?.type === 'compare' && params.has('pair')) {
    const pair = params.get('pair').split(',').map(Number);
    if (
      pair.length === 2 &&
      pair.every(Number.isInteger) &&
      pair[0] >= 0 &&
      pair[0] < pair[1] &&
      pair[1] < out.pins?.length
    )
      out.pair = pair;
  }
  if (params.has('papers')) {
    const [topic, sort, era] = params.get('papers').split('~');
    const settings = paperSettings({topic, sort, era}, focus?.type === 'term');
    if (settings) out.paperFilters = settings;
  }
  const camera = (params.get('cam') || '').split(',').map(Number);
  if (
    [4, 7].includes(camera.length) &&
    camera.every(n => Number.isFinite(n) && Math.abs(n) <= 10000) &&
    camera.slice(0, 3).every(n => Math.abs(n) <= 1000) &&
    camera.slice(0, 3).some(n => n !== 0) &&
    camera[3] > 50 &&
    camera[3] < 2000
  )
    out.camera = camera;
  if (!project && isPrivateView(out)) return {unavailableView: 'local'};
  if (params.has('f') && !focus) out.unavailableView = 'invalid';
  return out;
}

// Before rendering any result, validate every referenced ID, including pins
// outside the layer stack. Never substitute the atlas under a missing ROI.
export function checkView(view, registry) {
  if (view.unavailableView) return view.unavailableView;
  const valid = pin => pin?.type === 'sphere' || registry.byId.get(pin.atlasId)?.byId.has(pin.regionId);
  if (view.parts) {
    const {atlasId, hidden} = view.parts;
    const atlas = registry.byId.get(atlasId);
    if (
      !atlas ||
      view.spread ||
      view.inflated ||
      new Set(hidden).size !== hidden.length ||
      hidden.some(id => !atlas.byId.has(id))
    )
      return 'invalid';
  }
  if (view.activeAtlas && !registry.byId.has(view.activeAtlas)) return 'invalid';
  if (view.layers?.some(l => l.kind === 'atlas' && !registry.byId.has(l.atlasId))) return 'invalid';
  if (view.focus?.type === 'region' && !valid(view.focus)) return 'invalid';
  if (view.pins?.some(pin => !valid(pin) || registry.byId.get(pin.atlasId)?.byId.get?.(pin.regionId)?.surfaceOnly))
    return 'invalid';
  return null;
}
