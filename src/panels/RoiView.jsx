import {useMemo} from 'react';
import {ArrowLeft, ArrowLeftRight, Download, Layers, Pin, PinOff} from 'lucide-react';
import {counterpart, labelSide} from '../engine/concepts.js';
import {openConcept, selectConceptRegion} from '../app/conceptNavigation.js';
import {addAtlasLayer, focusRegion, focusSphere, pinKey, togglePin, useStore, setView, setFocus} from '../app/store.js';
import {useFocusRoi, useMediaQuery} from '../app/hooks.js';
import {atlasName, formatPoint, formatVolume, regionAltName, regionName, useT} from '../app/i18n.js';
import {downloadMask} from '../engine/export.js';
import {sampleMask} from '../engine/comparison.js';
import {resolution} from '../app/comparisons.js';
import FunctionTab from './FunctionTab.jsx';
import PapersTab from './PapersTab.jsx';
import OverlapTab from './OverlapTab.jsx';
import {SaveItem} from './SaveItem.jsx';
import Notebook from './Notebook.jsx';
import NotesTab, {LearningNote} from './NotesTab.jsx';

const TABS = ['function', 'papers', 'overlap', 'notes'];
const RADII = [4, 6, 8, 10, 12, 16];

export default function RoiView({children}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const focus = useStore(state => state.focus);
  const tab = useStore(state => state.tab);
  const pins = useStore(state => state.pins);
  const layers = useStore(state => state.layers);
  const roi = useFocusRoi();
  const prior = useStore(s => s.conceptReturn);
  const other = useMemo(
    () => (roi?.type === 'region' ? counterpart(roi.atlas, roi.region) : null),
    [roi?.atlas, roi?.region],
  );
  const narrow = useMediaQuery('(max-width: 940px)');
  const sheet = useStore(s => s.sheet);
  const showBody = !narrow || sheet === 'inspect';

  const pin = useMemo(
    () => (focus.type === 'sphere' ? focus : {atlasId: focus.atlasId, regionId: focus.regionId}),
    [focus],
  );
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
  const back = isRegion && prior?.atlasId === roi.atlas.id && prior.regionId === roi.region.id ? prior.selection : null;
  const atlasShown =
    isRegion &&
    layers.some(
      layer => layer.kind === 'atlas' && layer.atlasId === roi.atlas.id && layer.visible && layer.opacity > 0,
    );
  const title = isRegion ? regionName(roi.region, lang) : t('focus.sphere.title', {r: roi.radius});
  const alt = isRegion ? regionAltName(roi.region, lang) : '';
  const fileName = isRegion ? `${roi.atlas.id}-${roi.region.id}` : `sphere-${roi.center.join('_')}-r${roi.radius}`;

  return (
    <section className="focus">
      {back && (
        <button className="concept-back" onClick={() => openConcept(back.code, back.hemi, back.atlasId)}>
          <ArrowLeft size={14} />
          {lang === 'zh' ? '返回 ' + back.code + ' 分区' : 'Back to ' + back.code + ' parcels'}
        </button>
      )}
      <p className="focus-kind">
        {isRegion ? atlasName(roi.atlas, lang) : t('focus.sphere')}
        {isRegion &&
          (roi.atlas.custom ||
            roi.atlas.alignment === 'registered' ||
            roi.atlas.alignment === 'affine' ||
            roi.atlas.alignment === 'surface') && <span>{t('library.align.' + roi.atlas.alignment)}</span>}
        {isRegion && roi.region.abbr && <span className="focus-abbr">{roi.region.abbr}</span>}
      </p>
      <h2 className="focus-title" aria-live="polite">
        {title}
      </h2>
      {alt && <p className="focus-alt">{alt}</p>}
      {showBody && tab !== 'notes' && <LearningNote roi={roi} />}
      <dl className="focus-facts">
        <div>
          <dt>{t('focus.volume')}</dt>
          <dd className="num">
            {roi.region?.surfaceOnly ? (lang === 'zh' ? '仅表面' : 'Surface only') : formatVolume(roi.mm3, lang)}
          </dd>
        </div>
        <div>
          <dt>{t(isRegion ? 'focus.anchor' : 'focus.centre')}</dt>
          <dd className="num">{formatPoint(roi.anchor)}</dd>
        </div>
        {!isRegion && (
          <div>
            <dt>{t('focus.radius')}</dt>
            <dd>
              <select
                className="focus-radius"
                value={roi.radius}
                onChange={event => focusSphere(roi.center, Number(event.target.value))}
                aria-label={t('focus.radius')}
              >
                {RADII.map(radius => (
                  <option key={radius} value={radius}>
                    {radius} mm
                  </option>
                ))}
              </select>
            </dd>
          </div>
        )}
      </dl>
      <div className="focus-actions">
        <button className="btn" disabled={roi.region?.surfaceOnly} onClick={() => togglePin(pin)} aria-pressed={pinned}>
          {pinned ? <PinOff size={14} strokeWidth={1.8} /> : <Pin size={14} strokeWidth={1.8} />}
          {t(pinned ? 'focus.unpin' : 'focus.pin')}
        </button>
        {other && (
          <button
            className="btn"
            title={regionName(other, lang)}
            onClick={() =>
              back ? selectConceptRegion(roi.atlas.id, other.id, back) : focusRegion(roi.atlas.id, other.id)
            }
          >
            <ArrowLeftRight size={14} />
            {labelSide(other) === 'L'
              ? lang === 'zh'
                ? '看左侧'
                : 'View left'
              : lang === 'zh'
                ? '看右侧'
                : 'View right'}
          </button>
        )}
        {isRegion && !atlasShown && (
          <button className="btn" onClick={() => addAtlasLayer(roi.atlas.id)}>
            <Layers size={14} strokeWidth={1.8} />
            {t('focus.showAtlas')}
          </button>
        )}
        {pins.length >= 2 && (
          <button className="btn btn-primary" onClick={() => setFocus({type: 'compare'})}>
            {t('compare.open', {n: pins.length})}
          </button>
        )}
        <button
          className="btn btn-quiet"
          disabled={!roi.mm3}
          onClick={() => downloadMask(sampleMask(roi, roi.grid), fileName, roi.grid)}
          title={t('focus.export')}
        >
          <Download size={14} strokeWidth={1.8} />
          NIfTI
        </button>
        {isRegion && !roi.atlas.custom && <SaveItem item={roi.key} label={title} />}
      </div>
      {children}
      {tab === 'notes' && <Notebook key={roi.key} />}
      <div className="tabs" role="tablist" aria-label={title}>
        {TABS.map(id => (
          <button
            key={id}
            role="tab"
            id={'tab-' + id}
            aria-controls="roi-panel"
            tabIndex={tab === id ? 0 : -1}
            aria-selected={tab === id}
            onKeyDown={event => {
              const n = TABS.indexOf(id);
              const next = {
                ArrowLeft: (n + TABS.length - 1) % TABS.length,
                ArrowRight: (n + 1) % TABS.length,
                Home: 0,
                End: TABS.length - 1,
              }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              setView({tab: TABS[next]});
              document.getElementById('tab-' + TABS[next])?.focus();
            }}
            onClick={() => setView({tab: id})}
          >
            {t(`tab.${id}`)}
          </button>
        ))}
      </div>
      {showBody && (
        <div className="tab-body" role="tabpanel" id="roi-panel" aria-labelledby={'tab-' + tab}>
          {!roi.sampledCount ? (
            <p className="notice" role="status">
              {roi.region?.surfaceOnly
                ? lang === 'zh'
                  ? '该 H 分区位于模板皮层带之外。仅显示表面，不提供体积、重叠或坐标文献统计。'
                  : 'Area H falls outside this template ribbon. Surface only. Volume, overlap and coordinate statistics are unavailable.'
                : t('focus.emptyGrid')}
            </p>
          ) : (
            <>
              {tab === 'function' && <FunctionTab roi={roi} />}
              {tab === 'papers' && <PapersTab key={roi.key} roi={roi} />}
              {tab === 'overlap' && <OverlapTab roi={roi} />}
              {tab === 'notes' && <NotesTab roi={roi} />}
            </>
          )}
        </div>
      )}
      <details className="disclosure">
        <summary>{t('focus.space')}</summary>
        <p>
          MNI152NLin6Asym · {t('focus.source')} {resolution(roi.grid)}
        </p>
        <p>{t('focus.sampling', {n: roi.sampledCount})}</p>
        {isRegion && (
          <p>
            {roi.atlas.short} #{roi.region.id} · {roi.atlas.about?.[lang]}
          </p>
        )}
        {roi.atlas?.custom && (
          <p>
            {roi.atlas.source} · SHA-256 {roi.atlas.sha256}
          </p>
        )}
        {roi.atlas?.cite && <p>{roi.atlas.cite}</p>}
      </details>
    </section>
  );
}
