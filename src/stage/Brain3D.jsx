import {useEffect, useRef, useState} from 'react';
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

  useEffect(() => {
    let scene;
    try {
      scene = new BrainScene(hostRef.current, {
        onPick: hit => setCursor(resolvePick(hit).point, {focus: true, push: true}),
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
  }, [langRef]);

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
    if (spread && !allowMedial) setView({spread: false, camera: null});
  }, [spread, allowMedial]);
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
            {!spread && (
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
          <div className="surface-controls" role="group" aria-label={zh ? '三维表面' : '3D surfaces'}>
            {!spread && (
              <button
                aria-pressed={cerebellum}
                aria-label={zh ? '小脑表面' : 'Cerebellum surface'}
                title={zh ? '切换小脑表面，仅影响三维显示' : 'Toggle the cerebellar surface in 3D only'}
                onClick={() => setView({cerebellum: !cerebellum})}
              >
                {zh ? '小脑' : 'Cerebellum'}
              </button>
            )}
            {!auto && !spread && (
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
                aria-label={spread ? (zh ? '合拢半球' : 'Rejoin hemispheres') : zh ? '展开内侧面' : 'Medial view'}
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
          </div>
          {spread && (
            <div className="medial-sides" aria-hidden="true" ref={medialRef}>
              <b>{zh ? '左' : 'L'}</b>
              <b>{zh ? '右' : 'R'}</b>
            </div>
          )}
          {spread && <span className="medial-key">{zh ? '内侧面 · 仅皮层' : 'Medial · cortex only'}</span>}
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
