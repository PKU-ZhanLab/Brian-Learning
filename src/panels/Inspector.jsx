import {useEffect, useMemo, useState} from 'react';
import {CircleDot, Copy} from 'lucide-react';
import {focusRegion, focusSphere, getState, setCursor, setHover, toast, useStore} from '../app/store.js';
import {atlasName, regionName, useT} from '../app/i18n.js';
import {getLoadedAtlas, labelAt} from '../data/registry.js';
import RoiView from './RoiView.jsx';
import PaperView from './PaperView.jsx';
import TermView from './TermView.jsx';
import CompareView from './CompareView.jsx';

const AXES = ['x', 'y', 'z'];

function CoordinateInput({axis, value}) {
  const [text, setText] = useState(String(Math.round(value)));
  useEffect(() => setText(String(Math.round(value))), [value]);
  const commit = raw => {
    const number = Number(String(raw).replace('−', '-'));
    if (!Number.isFinite(number) || Math.abs(number) > 130) {
      setText(String(Math.round(value)));
      return;
    }
    const next = [...getState().cursor];
    next[axis] = number;
    setCursor(next, {focus: true, push: true});
  };
  return (
    <label className="coord">
      <span>{AXES[axis]}</span>
      <input
        inputMode="numeric"
        value={text.replace('-', '−')}
        onChange={event => setText(event.target.value)}
        onBlur={event => commit(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            commit(Math.round(value) + (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 5 : 1));
          }
        }}
        aria-label={`${AXES[axis]} (mm)`}
      />
    </label>
  );
}

function Here() {
  const t = useT();
  const lang = useStore(state => state.lang);
  const cursor = useStore(state => state.cursor);
  const registry = useStore(state => state.registry);
  const layers = useStore(state => state.layers);
  const focus = useStore(state => state.focus);
  const tick = useStore(state => state.atlasTick);
  const libraryReady = useStore(state => state.libraryReady);

  const rows = useMemo(() => {
    const inLayers = [...layers].reverse().filter(layer => layer.kind === 'atlas').map(layer => layer.atlasId);
    const order = [...new Set([...inLayers, ...registry.atlases.map(atlas => atlas.id)])];
    const out = [];
    for (const id of order) {
      const listed = inLayers.includes(id);
      const meta = registry.byId.get(id);
      // The six Schaefer variants would crowd the table; outside the layer stack one stands for all.
      if (!listed && meta.family === 'schaefer' && id !== 'schaefer400-7') continue;
      const atlas = getLoadedAtlas(id);
      if (!atlas) continue;
      const regionId = labelAt(atlas, cursor[0], cursor[1], cursor[2]);
      if (!regionId && !listed) continue;
      out.push({atlas, region: regionId ? atlas.byId.get(regionId) : null, listed});
    }
    return out;
  }, [cursor, layers, registry, tick]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cursor.map(v => Math.round(v)).join(', '));
      toast('copied');
    } catch {
      /* clipboard unavailable: the numbers are selectable in the inputs */
    }
  };

  const labelled = rows.filter(row => row.region);
  return (
    <section className="here">
      <div className="here-coords" title={t('here.space')}>
        {AXES.map((_, axis) => <CoordinateInput key={axis} axis={axis} value={cursor[axis]} />)}
        <span className="here-unit">mm</span>
        <span className="here-tools">
          <button className="icon-btn" onClick={copy} title={t('here.copy')} aria-label={t('here.copy')}><Copy size={14} strokeWidth={1.8} /></button>
          <button className="icon-btn" onClick={() => focusSphere(cursor)} title={t('here.sphere')} aria-label={t('here.sphere')}><CircleDot size={15} strokeWidth={1.8} /></button>
        </span>
      </div>
      <h2>{t('here.title')}</h2>
      {labelled.length === 0 && libraryReady && <p className="here-none">{t('here.none')}</p>}
      <ul className="conc" onPointerLeave={() => setHover(null)}>
        {rows.map(({atlas, region}) => {
          const current = focus?.type === 'region' && focus.atlasId === atlas.id && region && focus.regionId === region.id;
          return (
            <li key={atlas.id}>
              {region ? (
                <button
                  className="conc-row"
                  aria-current={current ? 'true' : undefined}
                  onClick={() => focusRegion(atlas.id, region.id, {moveCursor: false})}
                  onPointerEnter={() => setHover({atlasId: atlas.id, regionId: region.id})}
                  title={atlasName(atlas, lang)}
                >
                  <i className="swatch" style={{background: `rgb(${region.color.join(',')})`}} />
                  <span className="conc-atlas">{atlas.short}</span>
                  <span className="conc-name">{regionName(region, lang)}</span>
                </button>
              ) : (
                <div className="conc-row is-empty" title={atlasName(atlas, lang)}>
                  <i className="swatch" />
                  <span className="conc-atlas">{atlas.short}</span>
                  <span className="conc-name">—</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!libraryReady && <p className="here-none">{t('here.loading')}</p>}
    </section>
  );
}

function FocusBody() {
  const t = useT();
  const focus = useStore(state => state.focus);
  const activeAtlas = useStore(state => state.activeAtlas);
  useStore(state => state.atlasTick);
  if (!focus && !getLoadedAtlas(activeAtlas)) {
    // First load: the opening selection appears as soon as its atlas arrives.
    return (
      <section className="focus" aria-busy="true">
        <p className="tab-lead" role="status">{t('app.loading')}</p>
        <div className="skeleton" style={{width: '62%', height: 22}} />
        <div className="skeleton" style={{width: '40%', marginTop: 12}} />
      </section>
    );
  }
  if (!focus) {
    return (
      <section className="focus focus-empty">
        <h2 className="focus-title">{t('focus.empty.title')}</h2>
        <p>{t('focus.empty.body')}</p>
      </section>
    );
  }
  if (focus.type === 'paper') return <PaperView key={focus.study} pmid={focus.study} />;
  if (focus.type === 'term') return <TermView key={focus.term} term={focus.term} />;
  if (focus.type === 'compare') return <CompareView />;
  return <RoiView />;
}

export default function Inspector() {
  return (
    <div className="inspector">
      <Here />
      <FocusBody />
    </div>
  );
}
