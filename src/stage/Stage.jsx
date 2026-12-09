import {lazy, Suspense, useEffect, useRef} from 'react';
import {Box, Columns3, LayoutPanelTop} from 'lucide-react';
import {setView, useStore} from '../app/store.js';
import {useElementSize} from '../app/hooks.js';
import {useT} from '../app/i18n.js';
import {themeOf} from '../app/theme.js';
import {paintGround} from './ground.js';
import SliceView from './SliceView.jsx';

const Brain3D = lazy(() => import('./Brain3D.jsx'));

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
    const frame = requestAnimationFrame(() => paintGround(canvas, Math.round(size.width), Math.round(size.height), themeOf(theme).ground));
    return () => cancelAnimationFrame(frame);
  }, [size.width, size.height, theme]);
  return <canvas className="stage-ground" ref={ref} aria-hidden="true" />;
}

export default function Stage() {
  const t = useT();
  const layout = useStore(state => state.layout);
  return (
    <>
    <Ground />
    <div className={`stage-grid layout-${layout}`}>
      {layout !== 'slices' && (
        <section className="stage-3d" aria-label={t('view.3d.aria')}>
          <Suspense fallback={<p className="stage-note" role="status">{t('stage.loading3d')}</p>}>
            <Brain3D />
          </Suspense>
        </section>
      )}
      {layout !== '3d' && (
        <section className="stage-slices">
          <SliceView view="sagittal" />
          <SliceView view="coronal" />
          <SliceView view="axial" />
        </section>
      )}
      <div className="stage-layout seg" role="group" aria-label={t('stage.layout.both')}>
        {LAYOUTS.map(([id, Icon]) => (
          <button key={id} aria-pressed={layout === id} title={t(`stage.layout.${id}`)} aria-label={t(`stage.layout.${id}`)} onClick={() => setView({layout: id})}>
            <Icon size={15} strokeWidth={1.8} />
          </button>
        ))}
      </div>
    </div>
    </>
  );
}
