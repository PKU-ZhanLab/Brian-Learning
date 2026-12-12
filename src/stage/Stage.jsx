import {lazy, Suspense, useEffect, useRef} from 'react';
import {Box, Columns3, LayoutPanelTop} from 'lucide-react';
import {setState, setView, useStore} from '../app/store.js';
import {loadAtlas} from '../data/registry.js';
import {useElementSize, useMediaQuery} from '../app/hooks.js';
import {useT} from '../app/i18n.js';
import {themeOf} from '../app/theme.js';
import {paintGround} from './ground.js';
import SliceView from './SliceView.jsx';

function Unavailable() {
  useEffect(() => setView({layout: 'slices', webglUnavailable: true}), []);
  return null;
}
const Brain3D = lazy(() => import('./Brain3D.jsx').catch(() => ({default: Unavailable})));

const LAYOUTS = [
  ['both', LayoutPanelTop],
  ['3d', Box],
  ['slices', Columns3],
];

function Ground() {
  const ref = useRef(null);
  const size = useElementSize(ref);
  const theme = useStore(state => state.theme);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || size.width < 2 || size.height < 2) return undefined;
    const frame = requestAnimationFrame(() =>
      paintGround(canvas, Math.round(size.width), Math.round(size.height), themeOf(theme).ground),
    );
    return () => cancelAnimationFrame(frame);
  }, [size.width, size.height, theme]);
  return <canvas className="stage-ground" ref={ref} aria-hidden="true" />;
}

export default function Stage() {
  const t = useT();
  const layout = useStore(state => state.layout);
  const narrow = useMediaQuery('(max-width: 940px)');
  const theme = useStore(s => s.theme);
  const sheet = useStore(s => s.sheet);
  const plane = useStore(s => s.plane);
  const failed = useStore(s => s.failedAtlases);
  const isSource = useStore(s => s.focus?.type === 'sources');
  const webglUnavailable = useStore(s => s.webglUnavailable);
  const templateError = useStore(s => s.templateError);
  const layers = useStore(s => s.layers);
  const hasMap = layers.some(l => l.kind === 'map' && l.visible && l.opacity > 0);
  const planes = ['sagittal', 'coronal', 'axial'];
  const compact = narrow && (layout !== 'slices' || sheet);
  const retry = () => {
    setState(s => ({templateError: false, templateRetry: s.templateRetry + 1}));
    for (const id of failed)
      loadAtlas(id)
        .then(() => setState(s => ({failedAtlases: s.failedAtlases.filter(x => x !== id)})))
        .catch(() => {});
  };
  return (
    <>
      {theme !== 'atlas' && <Ground />}
      {webglUnavailable && (
        <div className="webgl-notice" role="status">
          {t('stage.fallback')}{' '}
          <button className="text-action" onClick={() => setView({layout: 'both', webglUnavailable: false})}>
            {t('stage.try')}
          </button>
        </div>
      )}
      {(templateError || failed.length > 0) && (
        <div className="data-warning" role="alert">
          {templateError ? t('stage.templateFailed') : t('stage.missingAtlas') + ' · ' + failed.join(', ')}
          <button className="text-action" onClick={retry}>
            {t('common.retry')}
          </button>
        </div>
      )}
      <div className={`stage-grid layout-${layout}`}>
        {layout !== 'slices' && (
          <section className="stage-3d" aria-label={t('view.3d.aria')}>
            <Suspense
              fallback={
                <p className="stage-note" role="status">
                  {t('stage.loading3d')}
                </p>
              }
            >
              <Brain3D />
            </Suspense>
            {(isSource || hasMap) && (
              <span className="map-legend">{t(isSource ? 'sources.noOverlay' : 'stage.map')}</span>
            )}
          </section>
        )}
        {layout !== '3d' && (
          <section className="stage-slices">
            {compact && (
              <div className="plane-tabs seg" role="group" aria-label={t('plane.title')}>
                {planes.map(p => (
                  <button key={p} aria-pressed={p === plane} onClick={() => setView({plane: p})}>
                    {t('view.' + p)}
                  </button>
                ))}
              </div>
            )}
            {(compact ? [plane] : planes).map(p => (
              <SliceView key={p} view={p} />
            ))}
          </section>
        )}
        <div className="stage-layout seg" role="group" aria-label={t('stage.layout.both')}>
          {LAYOUTS.map(([id, Icon]) => (
            <button
              key={id}
              aria-pressed={layout === id}
              title={t(`stage.layout.${id}`)}
              aria-label={t(`stage.layout.${id}`)}
              onClick={() => setView({layout: id})}
            >
              <Icon size={15} strokeWidth={1.8} />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
