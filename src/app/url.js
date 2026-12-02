// The view lives in the URL hash so any state can be shared as a link.
//   #c=-38,-22,56 & l=dk~f~85,yeo7~o~100 & a=dk & f=r~dk~23 & v=both & g=1 & p=...

const MODE_CODE = {fill: 'f', outline: 'o', both: 'b'};
const CODE_MODE = {f: 'fill', o: 'outline', b: 'both'};

function encodeFocus(focus) {
  if (!focus) return '';
  if (focus.type === 'region') return `r~${focus.atlasId}~${focus.regionId}`;
  if (focus.type === 'sphere') return `s~${focus.center.join('~')}~${focus.radius}`;
  if (focus.type === 'paper') return `p~${focus.study}`;
  if (focus.type === 'term') return `t~${encodeURIComponent(focus.term)}`;
  if (focus.type === 'compare') return 'c';
  return '';
}

function decodeFocus(text) {
  if (!text) return null;
  const parts = text.split('~');
  if (parts[0] === 'r' && parts.length === 3 && Number.isInteger(Number(parts[2]))) {
    return {type: 'region', atlasId: parts[1], regionId: Number(parts[2])};
  }
  if (parts[0] === 's' && parts.length === 5) {
    const numbers = parts.slice(1).map(Number);
    if (numbers.every(Number.isFinite) && numbers[3] > 0 && numbers[3] <= 40) {
      return {type: 'sphere', center: numbers.slice(0, 3), radius: numbers[3]};
    }
    return null;
  }
  if (parts[0] === 'p' && /^\d+$/.test(parts[1] || '')) return {type: 'paper', study: Number(parts[1])};
  if (parts[0] === 't' && parts[1]) return {type: 'term', term: decodeURIComponent(parts.slice(1).join('~'))};
  if (parts[0] === 'c') return {type: 'compare'};
  return null;
}

export function encodeUrl(state) {
  const params = [];
  params.push(`c=${state.cursor.map(v => Math.round(v * 10) / 10).join(',')}`);
  const atlasLayers = state.layers.filter(layer => layer.kind === 'atlas');
  params.push(
    `l=${atlasLayers
      .map(layer => `${layer.atlasId}~${MODE_CODE[layer.mode] || 'f'}~${Math.round(layer.opacity * 100)}${layer.visible ? '' : '~h'}`)
      .join(',')}`,
  );
  params.push(`a=${state.activeAtlas}`);
  const focus = encodeFocus(state.focus);
  if (focus) params.push(`f=${focus}`);
  if (state.layout !== 'both') params.push(`v=${state.layout}`);
  if (state.glass === true) params.push('g=1');
  if (state.pins.length) params.push(`p=${state.pins.map(pin => encodeFocus(pin.type ? pin : {type: 'region', ...pin})).join(',')}`);
  if (state.tab && state.tab !== 'function') params.push(`tab=${state.tab}`);
  if (state.camera) params.push(`cam=${state.camera.join(',')}`);
  return `#${params.join('&')}`;
}

export function decodeUrl(hash) {
  const out = {};
  if (!hash || hash.length < 2) return out;
  const params = new Map(
    hash
      .slice(1)
      .split('&')
      .map(part => {
        const at = part.indexOf('=');
        return at < 0 ? [part, ''] : [part.slice(0, at), part.slice(at + 1)];
      }),
  );
  const cursor = (params.get('c') || '').split(',').map(Number);
  if (cursor.length === 3 && cursor.every(Number.isFinite) && cursor.every(v => Math.abs(v) < 200)) out.cursor = cursor;
  if (params.has('l')) {
    const layers = [];
    for (const item of params.get('l').split(',')) {
      const [atlasId, mode, opacity, hidden] = item.split('~');
      if (!/^[a-z0-9-]+$/.test(atlasId || '')) continue;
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
  out.glass = params.get('g') === '1' ? true : null;
  if (params.has('p')) {
    out.pins = params
      .get('p')
      .split(',')
      .map(decodeFocus)
      .filter(pin => pin && (pin.type === 'region' || pin.type === 'sphere'))
      .slice(0, 8);
  }
  if (['function', 'papers', 'overlap', 'notes'].includes(params.get('tab'))) out.tab = params.get('tab');
  const camera = (params.get('cam') || '').split(',').map(Number);
  if (camera.length === 4 && camera.every(Number.isFinite) && camera[3] > 50 && camera[3] < 2000) out.camera = camera;
  return out;
}
