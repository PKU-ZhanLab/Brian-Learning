import {useMemo} from 'react';
import {Download, Layers, Pin, PinOff} from 'lucide-react';
import {addAtlasLayer, focusSphere, pinKey, setState, togglePin, useStore} from '../app/store.js';
import {useFocusRoi} from '../app/hooks.js';
import {atlasName, formatPoint, formatVolume, regionAltName, regionName, useT} from '../app/i18n.js';
import {downloadMask} from '../engine/export.js';
import FunctionTab from './FunctionTab.jsx';
import PapersTab from './PapersTab.jsx';
import OverlapTab from './OverlapTab.jsx';
import NotesTab from './NotesTab.jsx';

const TABS = ['function', 'papers', 'overlap', 'notes'];
const RADII = [4, 6, 8, 10, 12, 16];

export default function RoiView() {
  const t = useT();
  const lang = useStore(state => state.lang);
  const focus = useStore(state => state.focus);
  const tab = useStore(state => state.tab);
  const pins = useStore(state => state.pins);
  const layers = useStore(state => state.layers);
  const roi = useFocusRoi();

  const pin = useMemo(() => (focus.type === 'sphere' ? focus : {atlasId: focus.atlasId, regionId: focus.regionId}), [focus]);
  const pinned = pins.some(existing => pinKey(existing) === pinKey(pin));

  if (!roi) {
    return (
      <section className="focus">
        <div className="skeleton" style={{width: '40%'}} />
        <div className="skeleton" style={{width: '70%', height: 22, marginTop: 10}} />
      </section>
    );
  }

  const isRegion = roi.type === 'region';
  const atlasShown = isRegion && layers.some(layer => layer.kind === 'atlas' && layer.atlasId === roi.atlas.id && layer.visible);
  const title = isRegion ? regionName(roi.region, lang) : t('focus.sphere.title', {r: roi.radius});
  const alt = isRegion ? regionAltName(roi.region, lang) : '';
  const fileName = isRegion ? `${roi.atlas.id}-${roi.region.id}` : `sphere-${roi.center.join('_')}-r${roi.radius}`;

  return (
    <section className="focus">
      <p className="focus-kind">
        {isRegion ? atlasName(roi.atlas, lang) : t('focus.sphere')}
        {isRegion && roi.region.abbr && <span className="focus-abbr">{roi.region.abbr}</span>}
      </p>
      <h2 className="focus-title">{title}</h2>
      {alt && <p className="focus-alt">{alt}</p>}
      <dl className="focus-facts">
        <div><dt>{t('focus.volume')}</dt><dd className="num">{formatVolume(roi.mm3, lang)}</dd></div>
        <div><dt>{t('focus.centre')}</dt><dd className="num">{formatPoint(roi.anchor)}</dd></div>
        {!isRegion && (
          <div>
            <dt>{t('focus.radius')}</dt>
            <dd>
              <select className="focus-radius" value={roi.radius} onChange={event => focusSphere(roi.center, Number(event.target.value))} aria-label={t('focus.radius')}>
                {RADII.map(radius => <option key={radius} value={radius}>{radius} mm</option>)}
              </select>
            </dd>
          </div>
        )}
      </dl>
      <div className="focus-actions">
        <button className="btn" onClick={() => togglePin(pin)} aria-pressed={pinned}>
          {pinned ? <PinOff size={14} strokeWidth={1.8} /> : <Pin size={14} strokeWidth={1.8} />}
          {t(pinned ? 'focus.unpin' : 'focus.pin')}
        </button>
        {isRegion && !atlasShown && (
          <button className="btn" onClick={() => addAtlasLayer(roi.atlas.id)}>
            <Layers size={14} strokeWidth={1.8} />
            {t('focus.showAtlas')}
          </button>
        )}
        <button className="btn btn-quiet" onClick={() => downloadMask(roi.mask, fileName)} title={t('focus.export')}>
          <Download size={14} strokeWidth={1.8} />
          NIfTI
        </button>
      </div>
      <div className="tabs" role="tablist">
        {TABS.map(id => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setState({tab: id})}>
            {t(`tab.${id}`)}
          </button>
        ))}
      </div>
      <div className="tab-body" role="tabpanel">
        {tab === 'function' && <FunctionTab roi={roi} />}
        {tab === 'papers' && <PapersTab roi={roi} />}
        {tab === 'overlap' && <OverlapTab roi={roi} />}
        {tab === 'notes' && <NotesTab roi={roi} />}
      </div>
    </section>
  );
}
