import {useEffect, useRef, useState} from 'react';
import {nextHidden} from './parts.js';
import {showCerebellum} from './anatomy.js';
import {Camera, RotateCcw, ScanEye, UnfoldHorizontal, FoldHorizontal} from 'lucide-react';
import * as THREE from 'three';
import {pickingAtlas, getState, setCursor, setHover, setState, setView, syncUrlSoon, useStore} from '../app/store.js';
import {useCursorVisible, useFocusRoi, useLatest} from '../app/hooks.js';
import {regionName, useT} from '../app/i18n.js';
import {getLoadedAtlas, labelAt} from '../data/registry.js';
import {saveBlob} from '../engine/export.js';
import {registerScene} from './capture.js';
import {BrainScene} from './brainScene.js';

const VIEW_BUTTONS = [
  ['left', 'L'],
  ['right', 'R'],
  ['front', 'A'],
  ['back', 'P'],
  ['top', 'S'],
  ['bottom', 'I'],
];
const DEPTHS = [1, 2.5, 4];
const AXES = [
  ['R', new THREE.Vector3(1, 0, 0)],
  ['A', new THREE.Vector3(0, 1, 0)],
  ['S', new THREE.Vector3(0, 0, 1)],
];

/** Where under the picked surface point the active atlas first has a label. */
function resolvePick(hit) {
  const atlas = getLoadedAtlas(pickingAtlas());
  const {surface, normal, solid} = hit;
  if (hit.part && atlas?.id === hit.atlasId) {
    const region = atlas.byId.get(hit.part);
    const p = surface.map((x, i) => x - normal[i] * 0.6);
    return {atlas, region, explicit: true, point: labelAt(atlas, ...p) === hit.part ? p : region.c};
  }
  if (atlas?.vertexLabels && hit.vertex != null) {
    const id = atlas.vertexLabels[hit.vertex];
    const region = atlas.byId.get(id);
    // The triangle's winning vertex is the exact shader label. A volume
    // projection can disagree at sulci, so retain the surface selection.
    const point = surface.map((x, i) => x - normal[i] * 1.5);
    if (region && !region.surfaceOnly) {
      for (const d of [1, 1.5, 2, 2.5, 3, 4]) {
        const p = surface.map((x, i) => x - normal[i] * d);
        if (labelAt(atlas, ...p) === id) return {point: p, atlas, region};
      }
    }
    return {point: region?.surfaceOnly ? surface : point, atlas, region, explicit: true};
  }
  if (atlas && !solid) {
    for (const depth of DEPTHS) {
      const point = [surface[0] - normal[0] * depth, surface[1] - normal[1] * depth, surface[2] - normal[2] * depth];
      const id = labelAt(atlas, point[0], point[1], point[2]);
      if (id) return {point, atlas, region: atlas.byId.get(id)};
    }
  }
  const inset = solid ? 1 : 1.5;
  const point = [surface[0] - normal[0] * inset, surface[1] - normal[1] * inset, surface[2] - normal[2] * inset];
  const id = atlas ? labelAt(atlas, point[0], point[1], point[2]) : 0;
  return {point, atlas, region: id ? atlas.byId.get(id) : null};
}

function updateCompass(svg, camera) {
  if (!svg) return;
  const direction = new THREE.Vector3();
  AXES.forEach(([, axis], n) => {
    direction.copy(axis).transformDirection(camera.matrixWorldInverse);
    const line = svg.children[n * 2];
    const text = svg.children[n * 2 + 1];
    const x = 28 + direction.x * 16,
      y = 28 - direction.y * 16;
    line.setAttribute('x2', x.toFixed(1));
    line.setAttribute('y2', y.toFixed(1));
    line.setAttribute('opacity', (0.45 + 0.55 * Math.max(0, direction.z + 0.6)).toFixed(2));
    text.setAttribute('x', (28 + direction.x * 23).toFixed(1));
    text.setAttribute('y', (31.5 - direction.y * 23).toFixed(1));
  });
}

export default function Brain3D() {
  const t = useT();
  const hostRef = useRef(null);
  const sceneRef = useRef(null);
  const compassRef = useRef(null);
  const medialRef = useRef(null);
  const [status, setStatus] = useState('loading');
  const [glassOn, setGlassOn] = useState(false);
  const [partStatus, setPartStatus] = useState('idle');
  const [erase, setErase] = useState(false);
  const eraseRef = useLatest(erase);
  const parts = useStore(s => s.parts);
  const [tip, setTip] = useState(null);
  const layers = useStore(state => state.layers);
  const theme = useStore(state => state.theme);
  const hover = useStore(state => state.hover);
  const cursor = useStore(state => state.cursor);
  const tick = useStore(state => state.atlasTick);
  const glass = useStore(state => state.glass);
  const cerebellum = useStore(showCerebellum);
  const auto = useStore(s => s.cerebellum == null);
  const spread = useStore(s => s.spread);
  const inflated = useStore(s => s.inflated);
  const [inflateError, setInflateError] = useState(false);
  const previous = useRef(null);
  const hasPeaks = useStore(s => ['studies', 'paper'].includes(s.focus?.type));
  const zh = useStore(s => s.lang === 'zh');
  const fly = useStore(state => state.fly);
  const lang = useStore(state => state.lang);
  const activeAtlas = useStore(state => state.activeAtlas);
  const epoch = useStore(s => s.viewEpoch);
  const langRef = useLatest(lang);
  const roi = useFocusRoi();
  const showCursor = useCursorVisible();
  const visibleAtlas = getLoadedAtlas(pickingAtlas(layers, activeAtlas));
  const partAtlas = parts && visibleAtlas?.id === parts.atlasId ? visibleAtlas : null;
  const selected = partAtlas && roi?.atlas === partAtlas && !roi?.region?.surfaceOnly ? roi.region.id : null;
  const pointing = hover?.atlasId === partAtlas?.id ? hover?.regionId : null;
  const changeParts = patch => setView({parts: {...parts, ...patch}});
  const exitParts = () => {
    setTip(null);
    setHover(null);
    setErase(false);
    setView({parts: null});
  };
  useEffect(() => {
    if (!partAtlas) {
      setErase(false);
      setPartStatus('idle');
    }
    if (status === 'ready') sceneRef.current.displayParts(partAtlas, parts, selected, pointing);
  }, [status, partAtlas, parts, selected, pointing]);
  useEffect(() => {
    setErase(false);
  }, [epoch, partAtlas?.id]);

  useEffect(() => {
    let scene;
    try {
      scene = new BrainScene(hostRef.current, {
        onParts: setPartStatus,
        onPick: hit => {
          const current = getState().parts;
          if (hit.part && current?.atlasId !== hit.atlasId) return;
          if (hit.part && eraseRef.current) {
            setView({parts: {...current, hidden: nextHidden(current.hidden, hit.part)}});
            setTip(null);
            setHover(null);
            return;
          }
          const {point, atlas, region, explicit} = resolvePick(hit);
          const surfaceFocus =
            explicit && region ? {type: 'region', atlasId: atlas.id, regionId: region.id} : undefined;
          if (!explicit || region) setCursor(point, {focus: true, push: true, surfaceFocus});
        },
        onHover: (hit, clientX, clientY) => {
          if (!hit) {
            setTip(null);
            setHover(null);
            return;
          }
          const {atlas, region} = resolvePick(hit);
          setHover(region ? {atlasId: atlas.id, regionId: region.id} : null);
          const rect = hostRef.current.getBoundingClientRect();
          setTip(
            region
              ? {
                  x: clientX - rect.left,
                  y: clientY - rect.top,
                  text: regionName(region, langRef.current),
                  swatch: region.color,
                }
              : null,
          );
        },
        onGlass: setGlassOn,
        onCamera: camera => {
          updateCompass(compassRef.current, camera);
          const tags = medialRef.current;
          if (!tags) return;
          const where = [-1, 1].map(side => new THREE.Vector3(side * 101, 30, -72).project(camera));
          const overlap = where[0].distanceTo(where[1]) < 0.18;
          where.forEach((point, i) => {
            const mark = tags.children[i];
            mark.hidden = overlap || Math.abs(point.x) > 0.94 || Math.abs(point.y) > 0.93 || Math.abs(point.z) > 1;
            mark.style.left = (point.x + 1) * 50 + '%';
            mark.style.top = (1 - point.y) * 50 + '%';
          });
        },
        onCameraEnd: camera => {
          setState({camera});
          syncUrlSoon();
        },
      });
    } catch {
      setStatus('failed');
      setView({layout: 'slices', webglUnavailable: true});
      return undefined;
    }
    sceneRef.current = scene;
    setStatus('loading');
    // Only the scene that is still mounted may report: development double-mounts this effect.
    scene.load(getState().registry).then(
      () => {
        if (sceneRef.current !== scene) return;
        setStatus('ready');
        setState({webglUnavailable: false});
      },
      () => {
        if (sceneRef.current !== scene) return;
        setStatus('failed');
        setView({layout: 'slices', webglUnavailable: true});
      },
    );
    return () => {
      scene.dispose();
      if (sceneRef.current === scene) sceneRef.current = null;
    };
  }, [langRef, eraseRef]);

  const allowMedial =
    !hasPeaks &&
    !['cerebellum', 'white-matter', 'subcortex'].includes(roi?.atlas?.coverage) &&
    !/cerebe|vermis|小脑/i.test(roi?.region?.name || '');
  function toggleMedial() {
    if (!spread) previous.current = {epoch, camera: sceneRef.current.getCamera()};
    setHover(null);
    setTip(null);
    setView({
      spread: !spread,
      fly: null,
      camera: spread && previous.current?.epoch === epoch ? previous.current.camera : null,
    });
  }
  useEffect(() => {
    if ((spread || inflated) && !allowMedial) setView({spread: false, inflated: false, camera: null});
  }, [spread, inflated, allowMedial]);
  useEffect(() => {
    if (status !== 'ready') return;
    let active = true;
    sceneRef.current.setInflation(inflated).catch(() => {
      if (active) {
        setInflateError(true);
        setView({inflated: false});
      }
    });
    return () => {
      active = false;
    };
  }, [inflated, status]);
  useEffect(() => {
    if (status === 'ready') sceneRef.current.setAnatomy(spread, cerebellum);
  }, [status, spread, cerebellum, zh]);
  useEffect(() => {
    if (status === 'ready') sceneRef.current?.applyCamera(getState().camera);
  }, [epoch, status, spread]);
  useEffect(() => sceneRef.current?.setTheme(theme), [theme, status]);
  useEffect(() => {
    if (status === 'ready') sceneRef.current?.setLayers(layers);
  }, [layers, tick, status]);
  useEffect(() => sceneRef.current?.setActiveAtlas(activeAtlas), [activeAtlas, layers, tick, status]);
  useEffect(() => sceneRef.current?.setHover(hover), [hover, layers, tick, status]);
  useEffect(() => {
    if (status !== 'ready') return;
    sceneRef.current?.setFocus(roi);
  }, [roi, status]);
  useEffect(() => sceneRef.current?.setCursor(cursor, showCursor), [cursor, status, showCursor]);
  useEffect(() => sceneRef.current?.setUserGlass(glass), [glass, status]);
  useEffect(() => {
    if (fly && status === 'ready') {
      sceneRef.current?.faceTowards(fly.point);
      setState({fly: null});
    }
  }, [fly, status]);

  useEffect(() => {
    if (status === 'ready' && sceneRef.current) return registerScene(sceneRef.current);
  }, [status]);
  const save = async () => {
    const blob = await sceneRef.current?.capture();
    if (blob) saveBlob(blob, 'neuroatlas-3d.png');
  };

  return (
    <>
      <div
        className={`brain-host${status === 'ready' ? ' is-ready' : ''}`}
        ref={hostRef}
        role="application"
        aria-label={t('view.3d.aria')}
      />
      {status === 'loading' && (
        <p className="stage-note" role="status">
          {t('stage.loading3d')}
        </p>
      )}
      {status === 'failed' && <p className="stage-note">{t('stage.webgl')}</p>}
      {status === 'ready' && (
        <>
          <div className="brain-tools">
            {!spread && (
              <div className="seg" role="group">
                {VIEW_BUTTONS.map(([id, letter]) => (
                  <button
                    key={id}
                    onClick={() => sceneRef.current?.setView(id)}
                    title={t(`stage.view.${id}`)}
                    aria-label={t(`stage.view.${id}`)}
                  >
                    {letter}
                  </button>
                ))}
              </div>
            )}
            <button
              className="icon-btn"
              onClick={() => sceneRef.current?.setView('home')}
              title={t('stage.reset')}
              aria-label={t('stage.reset')}
            >
              <RotateCcw size={15} strokeWidth={1.8} />
            </button>
            {!spread && !inflated && !parts && (
              <button
                className="icon-btn"
                aria-pressed={glassOn}
                onClick={() => setView({glass: !glassOn})}
                title={t('stage.glass')}
                aria-label={t('stage.glass')}
              >
                <ScanEye size={16} strokeWidth={1.8} />
              </button>
            )}
            <button className="icon-btn" onClick={save} title={t('bar.screenshot')} aria-label={t('bar.screenshot')}>
              <Camera size={15} strokeWidth={1.8} />
            </button>
          </div>
          {parts && (
            <div className="surface-controls part-tools" role="group" aria-label={zh ? 'ROI 分解' : 'ROI parts'}>
              <button aria-pressed={erase} disabled={partStatus !== 'ready'} onClick={() => setErase(!erase)}>
                {zh ? '点选隐藏' : 'Hide by tap'}
              </button>
              <button disabled={!selected} onClick={() => changeParts({hidden: nextHidden(parts.hidden, selected)})}>
                {parts.hidden.includes(selected)
                  ? zh
                    ? '恢复选中'
                    : 'Show selected'
                  : zh
                    ? '隐藏选中'
                    : 'Hide selected'}
              </button>
              <button disabled={!parts.hidden.length} onClick={() => changeParts({hidden: parts.hidden.slice(0, -1)})}>
                {zh ? '撤销' : 'Undo'}
              </button>
              <button
                disabled={!parts.hidden.length && !parts.gap}
                onClick={() => {
                  setErase(false);
                  changeParts({hidden: [], gap: 0});
                }}
              >
                {zh ? '全部复原' : 'Reset all'}
              </button>
              <button onClick={exitParts}>{zh ? '退出' : 'Exit'}</button>
              <div className="part-slider">
                <button aria-pressed={!!parts.gap} onClick={() => changeParts({gap: parts.gap ? 0 : 65})}>
                  {zh ? '炸开' : 'Explode'}
                </button>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={parts.gap}
                  aria-label={zh ? '分区间距' : 'ROI spacing'}
                  onChange={e => changeParts({gap: Number(e.target.value)})}
                />
                <output>{parts.gap}%</output>
                {parts.hidden.length > 0 && (
                  <select
                    aria-label={zh ? '恢复隐藏的脑区' : 'Restore a hidden region'}
                    value=""
                    onChange={e => changeParts({hidden: nextHidden(parts.hidden, Number(e.target.value))})}
                  >
                    <option value="" disabled>
                      {zh ? '已隐藏' : 'Hidden'} {parts.hidden.length}
                    </option>
                    {parts.hidden.map(id => (
                      <option key={id} value={id}>
                        {partAtlas?.byId.has(id) ? regionName(partAtlas.byId.get(id), lang) : id}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}
          {!parts && (
            <div className="surface-controls" role="group" aria-label={zh ? '三维表面' : '3D surfaces'}>
              {!spread && !inflated && !parts && (
                <button
                  aria-pressed={cerebellum}
                  aria-label={zh ? '小脑表面' : 'Cerebellum surface'}
                  title={zh ? '切换小脑表面，仅影响三维显示' : 'Toggle the cerebellar surface in 3D only'}
                  onClick={() => setView({cerebellum: !cerebellum})}
                >
                  {zh ? '小脑' : 'Cerebellum'}
                </button>
              )}
              {!auto && !spread && !inflated && (
                <button
                  className="surface-auto"
                  title={zh ? '按图层自动显示小脑' : 'Use visible layers to decide'}
                  aria-label={zh ? '自动显示小脑' : 'Auto cerebellum visibility'}
                  onClick={() => setView({cerebellum: null})}
                >
                  {zh ? '自动' : 'Auto'}
                </button>
              )}
              {allowMedial && (
                <button
                  aria-pressed={spread}
                  onClick={toggleMedial}
                  title={
                    zh
                      ? '分开皮层看左右内侧面。原始坐标与切片保持不变。'
                      : 'Show both medial surfaces. Slice coordinates stay unchanged.'
                  }
                >
                  {spread ? (
                    <FoldHorizontal aria-hidden="true" size={15} />
                  ) : (
                    <UnfoldHorizontal aria-hidden="true" size={15} />
                  )}
                  {spread ? (zh ? '合拢半球' : 'Rejoin') : zh ? '展开内侧' : 'Medial view'}
                </button>
              )}
              {allowMedial && (
                <button
                  aria-pressed={inflated}
                  title={zh ? '展开脑沟，保留原始坐标' : 'Expose buried cortex, preserving original coordinates'}
                  onClick={() => {
                    setInflateError(false);
                    setView({inflated: !inflated});
                  }}
                >
                  {zh ? '膨胀表面' : 'Inflated'}
                </button>
              )}
              {!hasPeaks && visibleAtlas && (
                <button
                  onClick={() => {
                    setPartStatus('loading');
                    setTip(null);
                    setHover(null);
                    setView({
                      spread: false,
                      inflated: false,
                      parts: {atlasId: visibleAtlas.id, gap: 0, hidden: []},
                      ...(spread ? {camera: null} : {}),
                    });
                  }}
                >
                  {zh ? '分解 ROI' : 'ROI parts'}
                </button>
              )}
            </div>
          )}
          {parts && (
            <span role="status" className="medial-key">
              {partStatus === 'failed'
                ? zh
                  ? '无法生成分区，请退出并重试'
                  : 'Cannot build regions. Exit to retry.'
                : partStatus !== 'ready'
                  ? zh
                    ? '正在构建分区…'
                    : 'Building regions…'
                  : partAtlas?.short +
                    ' · ' +
                    (erase ? (zh ? '点选隐藏' : 'Tap to hide') : zh ? '体积分区' : 'Volume ROIs')}
            </span>
          )}
          {inflateError && !parts && (
            <span className="medial-key" role="alert">
              {zh ? '膨胀表面未载入，请重试' : 'Inflated surface unavailable. Retry.'}
            </span>
          )}
          {spread && (
            <div className="medial-sides" aria-hidden="true" ref={medialRef}>
              <b>{zh ? '左' : 'L'}</b>
              <b>{zh ? '右' : 'R'}</b>
            </div>
          )}
          {!inflateError && (spread || inflated) && (
            <span className="medial-key">
              {inflated
                ? zh
                  ? '膨胀 · 仅皮层'
                  : 'Inflated · cortex only'
                : zh
                  ? '内侧面 · 仅皮层'
                  : 'Medial · cortex only'}
            </span>
          )}
          {!spread && (
            <svg className="brain-compass" viewBox="0 0 56 56" ref={compassRef} aria-hidden="true">
              {AXES.map(([letter]) => [
                <line key={`${letter}-line`} x1="28" y1="28" x2="28" y2="28" />,
                <text key={`${letter}-text`} textAnchor="middle">
                  {letter}
                </text>,
              ])}
            </svg>
          )}
        </>
      )}
      {tip && (
        <span className="brain-tip" style={{left: tip.x + 14, top: tip.y + 16}}>
          <i className="swatch" style={{background: `rgb(${tip.swatch.join(',')})`}} />
          {tip.text}
        </span>
      )}
    </>
  );
}
