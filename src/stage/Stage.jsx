import {lazy, Suspense} from 'react';
import {Box, Columns3, LayoutPanelTop} from 'lucide-react';
import {setView, useStore} from '../app/store.js';
import {useT} from '../app/i18n.js';
import SliceView from './SliceView.jsx';

const Brain3D = lazy(() => import('./Brain3D.jsx'));

const LAYOUTS = [
  ['both', LayoutPanelTop],
  ['3d', Box],
  ['slices', Columns3],
];

export default function Stage() {
  const t = useT();
  const layout = useStore(state => state.layout);
  return (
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
  );
}
