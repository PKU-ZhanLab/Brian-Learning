import {useEffect, useMemo, useRef, useState} from 'react';
import {pickingAtlas, getState, setCursor, setHover, useStore} from '../app/store.js';
import {useCursorVisible, useElementSize, useFocusRoi, useTemplate} from '../app/hooks.js';
import {regionName, useT} from '../app/i18n.js';
import {themeOf} from '../app/theme.js';
import {getLoadedAtlas, labelAt} from '../data/registry.js';
import {COLORMAPS, PIN_COLORS, ramp} from '../engine/colors.js';
import {REF_GRID} from '../engine/grid.js';
import {resolveRoi} from '../engine/roi.js';
import {BOUNDS, VIEWS, makeFrame, pixelToWorld, renderSlice, viewExtent} from './sliceRender.js';

const MAX_IMAGE_PIXELS = 420_000;

// The T1 template in the theme's light: violet shadows to warm whites, never grey.
const tones = new Map();
function templateTone(theme) {
  if (!tones.has(theme)) {
    const [dark, mid, light] = theme.template;
    tones.set(
      theme,
      ramp([
        [0, dark],
        [0.45, mid],
        [1, light],
      ]),
    );
  }
  return tones.get(theme);
}
const AXIS_NAMES = ['x', 'y', 'z'];

// Moving through a measured intersection must not dismiss the comparison.
// Otherwise selecting a slice is an explicit new region lookup.
const sliceCursor = (point, push = false) =>
  setCursor(point, {focus: !['compare', 'studies'].includes(getState().focus?.type), push});

const clampPoint = point => [
  Math.min(BOUNDS.x[1], Math.max(BOUNDS.x[0], point[0])),
  Math.min(BOUNDS.y[1], Math.max(BOUNDS.y[0], point[1])),
  Math.min(BOUNDS.z[1], Math.max(BOUNDS.z[0], point[2])),
];

export function sliceItems({template, layers, theme, intersection, hover, pins, roi, showCursor}) {
  const items = [];
  if (template) items.push({type: 'template', grid: template.grid, data: template.data, tone: templateTone(theme)});
  const hasMap = !!intersection || layers.some(l => l.kind === 'map' && l.visible && l.opacity > 0);
  // Maps stay above anatomy in both renderers.
  for (const layer of [...layers.filter(l => l.kind !== 'map'), ...layers.filter(l => l.kind === 'map')]) {
    if (!layer.visible) continue;
    if (layer.kind === 'atlas') {
      const atlas = getLoadedAtlas(layer.atlasId);
      if (atlas)
        items.push({
          type: 'labels',
          grid: atlas.grid,
          data: atlas.data,
          lut: atlas.lut,
          opacity: layer.opacity * (hasMap ? 0.2 : 1),
          mode: layer.mode,
        });
    } else if (layer.kind === 'map') {
      items.push({
        type: 'map',
        grid: layer.grid || REF_GRID,
        data: layer.data,
        threshold: layer.threshold,
        max: layer.max,
        opacity: layer.opacity,
        positive: COLORMAPS[layer.cmap || 'hot'],
        negative: layer.signed ? COLORMAPS.cool : null,
      });
    } else if (layer.kind === 'labels') {
      items.push({
        type: 'labels',
        grid: layer.grid,
        data: layer.data,
        lut: layer.lut,
        opacity: layer.opacity,
        mode: layer.mode,
      });
    }
  }
  pins.forEach((pin, n) => {
    const pinned = resolveRoi(pin.type === 'sphere' ? pin : {type: 'region', ...pin});
    if (pinned && pinned.key !== roi?.key && showCursor) {
      items.push({
        type: 'match',
        grid: pinned.grid,
        data: pinned.data,
        value: pinned.value,
        color: PIN_COLORS[n % PIN_COLORS.length],
        line: 1,
        thick: false,
      });
    }
  });
  if (intersection)
    items.push({
      type: 'match',
      grid: intersection.grid,
      data: intersection.mask,
      value: 1,
      color: [132, 46, 213],
      fill: 0.88,
      line: 1,
      thick: true,
    });
  if (hover) {
    const atlas = getLoadedAtlas(hover.atlasId);
    if (atlas && !(roi?.type === 'region' && roi.atlas === atlas && roi.value === hover.regionId)) {
      items.push({
        type: 'match',
        grid: atlas.grid,
        data: atlas.data,
        value: hover.regionId,
        color: theme.hover,
        line: 0.85,
        thick: false,
      });
    }
  }
  if (roi)
    items.push({
      type: 'match',
      grid: roi.grid,
      data: roi.data,
      value: roi.value,
      color: theme.rose,
      fill: 0.16,
      line: 1,
      thick: true,
    });

  return items;
}

export function drawOverlay(ctx, frame, cursor, width, height, dpr, theme, pointLayers, showCursor) {
  const k = width / (frame.bu[1] - frame.bu[0]);
  const toX = value => (frame.flip ? frame.bu[1] - value : value - frame.bu[0]) * k;
  const toY = value => (frame.bv[1] - value) * k;

  // Millimetre ticks along the left and bottom edges, as on a stereotaxic plate.
  ctx.lineWidth = dpr;
  ctx.strokeStyle = theme.tick;
  ctx.fillStyle = theme.tickText;
  ctx.font = `${Math.round(10.5 * dpr)}px "Alegreya Sans", sans-serif`;
  const labelEvery = k / dpr >= 2 ? 20 : 40;
  ctx.beginPath();
  for (let mm = Math.ceil(frame.bu[0] / 10) * 10; mm <= frame.bu[1]; mm += 10) {
    const x = Math.round(toX(mm)) + 0.5 * dpr;
    const long = mm % labelEvery === 0;
    ctx.moveTo(x, height);
    ctx.lineTo(x, height - (long ? 7 : 4) * dpr);
  }
  for (let mm = Math.ceil(frame.bv[0] / 10) * 10; mm <= frame.bv[1]; mm += 10) {
    const y = Math.round(toY(mm)) + 0.5 * dpr;
    const long = mm % labelEvery === 0;
    ctx.moveTo(0, y);
    ctx.lineTo((long ? 7 : 4) * dpr, y);
  }
  ctx.stroke();
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'center';
  for (let mm = Math.ceil(frame.bu[0] / labelEvery) * labelEvery; mm <= frame.bu[1]; mm += labelEvery) {
    const x = toX(mm);
    if (x < 22 * dpr || x > width - 14 * dpr) continue;
    ctx.fillText(String(mm).replace('-', '−'), x, height - 8 * dpr);
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (let mm = Math.ceil(frame.bv[0] / labelEvery) * labelEvery; mm <= frame.bv[1]; mm += labelEvery) {
    const y = toY(mm);
    if (y < 26 * dpr || y > height - 20 * dpr) continue;
    ctx.fillText(String(mm).replace('-', '−'), 9 * dpr, y);
  }

  // Reported coordinates near this plane fade with distance from it.
  for (const layer of pointLayers) {
    const points = layer.points;
    const [r, g, b] = layer.color || theme.rose;
    for (let n = 0; n < points.length; n += 3) {
      const distance = Math.abs(points[n + frame.w] - cursor[frame.w]);
      if (distance > 7) continue;
      const x = toX(points[n + frame.u]);
      const y = toY(points[n + frame.v]);
      const near = 1 - distance / 7;
      ctx.beginPath();
      ctx.arc(x, y, (2.2 + 2.6 * near) * dpr, 0, Math.PI * 2);
      const color = layer.colors?.[n / 3];
      ctx.fillStyle = color
        ? color +
          Math.round(255 * (0.25 + 0.7 * near))
            .toString(16)
            .padStart(2, '0')
        : `rgba(${r}, ${g}, ${b}, ${0.25 + 0.7 * near})`;
      ctx.fill();
      ctx.lineWidth = dpr;
      ctx.strokeStyle = `rgba(42, 39, 80, ${0.45 * near + 0.2})`;
      ctx.stroke();
    }
  }

  if (!showCursor) return;
  // Crosshair, open at the centre so it never hides the voxel it marks.
  const cx = Math.round(toX(cursor[frame.u])) + 0.5 * dpr;
  const cy = Math.round(toY(cursor[frame.v])) + 0.5 * dpr;
  const gap = 7 * dpr;
  const [gr, gg, gb] = theme.sun;
  ctx.strokeStyle = `rgba(${gr}, ${gg}, ${gb}, 0.9)`;
  ctx.lineWidth = dpr;
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, cy - gap);
  ctx.moveTo(cx, cy + gap);
  ctx.lineTo(cx, height);
  ctx.moveTo(0, cy);
  ctx.lineTo(cx - gap, cy);
  ctx.moveTo(cx + gap, cy);
  ctx.lineTo(width, cy);
  ctx.stroke();
}

export default function SliceView({view}) {
  const t = useT();
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const size = useElementSize(wrapRef);
  const template = useTemplate();
  const cursor = useStore(state => state.cursor);
  const layers = useStore(state => state.layers);
  const themeName = useStore(state => state.theme);
  const convention = useStore(state => state.convention);
  const hover = useStore(state => state.hover);
  const intersection = useStore(s => s.intersection);
  const pins = useStore(state => state.pins);
  const tick = useStore(state => state.atlasTick);
  const lang = useStore(state => state.lang);
  const roi = useFocusRoi();
  const showCursor = useCursorVisible();
  const [tip, setTip] = useState(null);
  const cache = useRef({key: '', frame: null, canvas: null});
  const frameRef = useRef(null);
  const dragging = useRef(false);
  const {w} = VIEWS[view];

  const geometry = useMemo(() => {
    const extent = viewExtent(view);
    if (size.width < 8 || size.height < 8) return null;
    const cssScale = Math.min(size.width / extent.width, size.height / extent.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return {
      cssWidth: extent.width * cssScale,
      cssHeight: extent.height * cssScale,
      width: Math.round(extent.width * cssScale * dpr),
      height: Math.round(extent.height * cssScale * dpr),
      imageScale: Math.min(cssScale * dpr, Math.sqrt(MAX_IMAGE_PIXELS / (extent.width * extent.height))),
      dpr,
    };
  }, [view, size.width, size.height]);

  // One pending frame at most. A burst of state changes (atlases arriving one
  // after another) must not keep cancelling the draw it is waiting for.
  const drawRef = useRef(null);
  const pending = useRef(0);
  // A StrictMode cleanup cancels the draw but preserves refs. A cancelled
  // id must not block the next mount from painting its first slice.
  useEffect(
    () => () => {
      cancelAnimationFrame(pending.current);
      pending.current = 0;
    },
    [],
  );

  useEffect(() => {
    drawRef.current = () => {
      const canvas = canvasRef.current;
      if (!canvas || !geometry) return;
      const theme = themeOf(themeName);
      const frame = makeFrame(view, cursor, geometry.imageScale, convention);
      frameRef.current = frame;
      if (canvas.width !== geometry.width || canvas.height !== geometry.height) {
        canvas.width = geometry.width;
        canvas.height = geometry.height;
      }
      const pinKeys = pins
        .map(pin => (pin.type === 'sphere' ? pin.center.join() + pin.radius : pin.atlasId + pin.regionId))
        .join('|');
      const key = [
        cursor[w],
        showCursor,
        intersection?.key || '',
        frame.W,
        frame.H,
        themeName,
        convention,
        tick,
        Boolean(template),
        roi?.key || '',
        hover ? hover.atlasId + hover.regionId : '',
        pinKeys,
        layers
          .map(
            layer =>
              `${layer.id}:${layer.visible}:${layer.opacity}:${layer.mode}:${layer.threshold}:${layer.version || 0}`,
          )
          .join('|'),
      ].join('/');
      const store = cache.current;
      if (store.key !== key) {
        const items = sliceItems({template, layers, theme, intersection, hover, pins, roi, showCursor});
        if (!store.canvas) store.canvas = document.createElement('canvas');
        if (store.canvas.width !== frame.W || store.canvas.height !== frame.H) {
          store.canvas.width = frame.W;
          store.canvas.height = frame.H;
          store.image = null;
        }
        const context = store.canvas.getContext('2d');
        store.image ||= context.createImageData(frame.W, frame.H);
        // Transparent outside the head, so the painted water shows around each slice.
        renderSlice(new Uint32Array(store.image.data.buffer), frame, items, null);
        context.putImageData(store.image, 0, 0);
        store.key = key;
      }
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, geometry.width, geometry.height);
      ctx.imageSmoothingEnabled = geometry.width > frame.W * 1.04;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(store.canvas, 0, 0, geometry.width, geometry.height);
      const pointLayers = layers.filter(layer => layer.visible && layer.kind === 'points');
      drawOverlay(ctx, frame, cursor, geometry.width, geometry.height, geometry.dpr, theme, pointLayers, showCursor);
    };
    if (!pending.current) {
      pending.current = requestAnimationFrame(() => {
        pending.current = 0;
        drawRef.current?.();
      });
    }
  }, [
    view,
    w,
    cursor,
    showCursor,
    layers,
    themeName,
    convention,
    hover,
    pins,
    intersection,
    tick,
    template,
    roi,
    geometry,
  ]);

  const pointFromEvent = event => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    if (!frame || !canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const col = ((event.clientX - rect.left) / rect.width) * frame.W;
    const row = ((event.clientY - rect.top) / rect.height) * frame.H;
    return clampPoint(pixelToWorld(frame, col + 0.5, row + 0.5, getState().cursor));
  };

  const onPointerDown = event => {
    if (event.button !== 0) return;
    const point = pointFromEvent(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = true;
    setTip(null);
    sliceCursor(point);
  };

  const onPointerMove = event => {
    const point = pointFromEvent(event);
    if (!point) return;
    if (dragging.current) {
      sliceCursor(point);
      return;
    }
    if (event.pointerType === 'touch') return;
    const atlas = getLoadedAtlas(pickingAtlas());
    const id = atlas ? labelAt(atlas, point[0], point[1], point[2]) : 0;
    const region = id ? atlas.byId.get(id) : null;
    setHover(region ? {atlasId: atlas.id, regionId: id} : null);
    const rect = event.currentTarget.getBoundingClientRect();
    setTip(
      region
        ? {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            text: regionName(region, lang),
            swatch: region.color,
          }
        : null,
    );
  };

  const endDrag = event => {
    if (!dragging.current) return;
    dragging.current = false;
    const point = pointFromEvent(event);
    if (point) sliceCursor(point, true);
  };

  const onLeave = () => {
    setTip(null);
    setHover(null);
  };

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;
    const onWheel = event => {
      event.preventDefault();
      const current = getState().cursor;
      const next = [...current];
      next[w] += (event.deltaY < 0 ? 1 : -1) * (event.shiftKey ? 5 : 1);
      sliceCursor(clampPoint(next));
    };
    element.addEventListener('wheel', onWheel, {passive: false});
    return () => element.removeEventListener('wheel', onWheel);
  }, [w]);

  const onKeyDown = event => {
    const frame = frameRef.current;
    if (!frame) return;
    const step = event.shiftKey ? 5 : 1;
    const next = [...getState().cursor];
    if (event.key === 'ArrowLeft') next[frame.u] += frame.flip ? step : -step;
    else if (event.key === 'ArrowRight') next[frame.u] += frame.flip ? -step : step;
    else if (event.key === 'ArrowUp') next[frame.v] += step;
    else if (event.key === 'ArrowDown') next[frame.v] -= step;
    else if (event.key === 'PageUp') next[frame.w] += step;
    else if (event.key === 'PageDown') next[frame.w] -= step;
    else return;
    event.preventDefault();
    sliceCursor(clampPoint(next));
  };

  const flip = convention === 'radio';
  const sides = view === 'sagittal' ? ['P', 'A'] : flip ? ['R', 'L'] : ['L', 'R'];
  const position = Number(cursor[w].toFixed(1));

  return (
    <div className="slice" ref={wrapRef}>
      <div
        className="slice-frame"
        style={geometry ? {width: geometry.cssWidth, height: geometry.cssHeight} : undefined}
        tabIndex={0}
        role="application"
        aria-label={t(`view.${view}.aria`, {axis: AXIS_NAMES[w], value: position})}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={onLeave}
      >
        <canvas ref={canvasRef} style={geometry ? {width: geometry.cssWidth, height: geometry.cssHeight} : undefined} />
        <span className="slice-tag">
          {t(`view.${view}`)}{' '}
          <b className="num">
            {AXIS_NAMES[w]} {String(position).replace('-', '−')}
          </b>
        </span>
        <span className="slice-side slice-side-a" aria-hidden="true">
          {sides[0]}
        </span>
        <span className="slice-side slice-side-b" aria-hidden="true">
          {sides[1]}
        </span>
        {tip && (
          <span
            className="slice-tip"
            style={{left: Math.min(tip.x + 14, Math.max(0, (geometry?.cssWidth || 0) - 150)), top: tip.y + 16}}
          >
            <i className="swatch" style={{background: `rgb(${tip.swatch.join(',')})`}} />
            {tip.text}
          </span>
        )}
      </div>
    </div>
  );
}
