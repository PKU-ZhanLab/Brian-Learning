import {useEffect, useLayoutEffect, useMemo, useState, useRef} from 'react';
import {CircleDot, Copy} from 'lucide-react';
import {focusRegion, focusSphere, getState, setCursor, setHover, setState, toast, useStore} from '../app/store.js';
import {useMediaQuery} from '../app/hooks.js';
import {atlasName, regionName, useT} from '../app/i18n.js';
import {atOpening, openingLabel} from '../data/firstView.js';
import {getLoadedAtlas, labelAt} from '../data/registry.js';
import {LearningBar} from './Lessons.jsx';
import Sources from './Sources.jsx';
import RoiView from './RoiView.jsx';
import {MultiStudy} from './PaperDesk.jsx';
import PaperView from './PaperView.jsx';
import TermView from './TermView.jsx';
import CompareView from './CompareView.jsx';

const AXES = ['x', 'y', 'z'];

function CoordinateInput({axis, value}) {
  // The browser owns the draft, including its caret and text composition.
  // Background atlas arrivals must never re-apply the last committed value.
  const field = useRef(null);
  const shown = String(value).replace('-', '−');
  useLayoutEffect(() => {
    field.current.value = shown;
  }, [shown]);
  const commit = raw => {
    const plain = raw.trim().replace('−', '-').replace(',', '.');
    const number = Number(plain);
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(plain) || !Number.isFinite(number) || Math.abs(number) > 130) {
      field.current.value = shown;
      return;
    }
    const next = [...getState().cursor];
    next[axis] = Math.round(number * 10) / 10;
    field.current.value = String(next[axis]).replace('-', '−');
    if (value !== next[axis]) setCursor(next, {focus: true, push: true});
  };
  return (
    <label className="coord">
      <span>{AXES[axis]}</span>
      <input
        inputMode="decimal"
        ref={field}
        defaultValue={shown}
        onBlur={event => commit(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') {
            event.currentTarget.value = shown;
            event.currentTarget.blur();
          }
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            commit(String(value + (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 5 : 1)));
          }
        }}
        aria-label={`${AXES[axis]} (mm)`}
      />
    </label>
  );
}

function Here({compact = false}) {
  const [all, setAll] = useState(false);
  const t = useT();
  const lang = useStore(state => state.lang);
  const cursor = useStore(state => state.cursor);
  const registry = useStore(state => state.registry);
  const layers = useStore(state => state.layers);
  const focus = useStore(state => state.focus);
  const tick = useStore(state => state.atlasTick);
  const libraryReady = useStore(state => state.libraryReady || (atOpening(state.cursor) && state.openingReady));

  const rows = useMemo(() => {
    const inLayers = [...layers]
      .reverse()
      .filter(layer => layer.kind === 'atlas')
      .map(layer => layer.atlasId);
    const order = [
      ...new Set([
        ...(focus?.type === 'region' ? [focus.atlasId] : []),
        ...inLayers,
        ...registry.atlases.map(atlas => atlas.id),
      ]),
    ];
    const out = [];
    for (const id of order) {
      const listed = inLayers.includes(id);
      const meta = registry.byId.get(id);
      if (!meta) continue;
      const loaded = getLoadedAtlas(id);
      const regionId = loaded ? labelAt(loaded, ...cursor) : atOpening(cursor) ? openingLabel(meta) : undefined;
      if (regionId === undefined) continue;
      const atlas = loaded || meta;
      if (!regionId && !listed) continue;
      out.push({atlas, region: regionId ? atlas.byId.get(regionId) : null, listed});
    }
    return out;
  }, [cursor, layers, registry, tick, focus]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cursor.join(', '));
      toast('copied');
    } catch {
      /* clipboard unavailable: the numbers are selectable in the inputs */
    }
  };

  const labelled = rows.filter(row => row.region);
  const short = useMediaQuery('(max-width:940px), (max-height:799px)');
  const minRows = compact || short ? 0 : 4;
  const visible = labelled.slice(0, minRows);
  const shown = all ? rows : visible;
  return (
    <section className="here">
      <div className="here-coords" title={t('here.space')}>
        {AXES.map((_, axis) => (
          <CoordinateInput key={axis} axis={axis} value={cursor[axis]} />
        ))}
        <span className="here-unit">mm</span>
        <span className="here-tools">
          <button className="icon-btn" onClick={copy} title={t('here.copy')} aria-label={t('here.copy')}>
            <Copy size={14} strokeWidth={1.8} />
          </button>
          <button
            className="icon-btn"
            onClick={() => focusSphere(cursor)}
            title={t('here.sphere')}
            aria-label={t('here.sphere')}
          >
            <CircleDot size={15} strokeWidth={1.8} />
          </button>
        </span>
      </div>
      <button
        className="conc-toggle"
        aria-busy={!libraryReady}
        aria-expanded={all}
        onClick={() => {
          if (!all) setState({requestLibrary: true});
          setAll(!all);
        }}
      >
        <span>{t('here.title')}</span>
        <span title={!libraryReady ? t('here.loading') : undefined}>
          {!libraryReady ? t('common.loading') : t(all ? 'here.less' : 'here.more', {n: labelled.length})}{' '}
          {all ? '−' : '+'}
        </span>
      </button>
      {all && labelled.length === 0 && libraryReady && <p className="here-none">{t('here.none')}</p>}
      <ul
        style={!all && !libraryReady && minRows ? {minHeight: minRows * 25} : undefined}
        className={'conc' + (all ? ' expanded' : '')}
        onPointerLeave={() => setHover(null)}
      >
        {shown.map(({atlas, region}) => {
          const current =
            focus?.type === 'region' && focus.atlasId === atlas.id && region && focus.regionId === region.id;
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
      {all && <p className="muted">{t('focus.localHelp')}</p>}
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
        <p className="tab-lead" role="status">
          {t('app.loading')}
        </p>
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
  if (focus.type === 'sources') return <Sources id={focus.id} />;
  if (focus.type === 'studies') return <MultiStudy key={focus.ids.join(',')} ids={focus.ids} />;
  if (focus.type === 'paper') return <PaperView key={focus.study} pmid={focus.study} />;
  if (focus.type === 'term') return <TermView key={focus.term} term={focus.term} />;
  if (focus.type === 'compare') return <CompareView />;
  return (
    <RoiView>
      <Here />
    </RoiView>
  );
}

export default function Inspector() {
  const scope = useStore(s => s.scope);
  const focus = useStore(s => s.focus);
  const ref = useRef(null);
  const key =
    focus?.type === 'region'
      ? focus.atlasId + ':' + focus.regionId
      : focus?.type + ':' + (focus?.study || focus?.term || focus?.id || '');
  useEffect(() => {
    if (ref.current) ref.current.parentElement.scrollTop = 0;
  }, [key]);
  return (
    <div className="inspector" ref={ref}>
      <LearningBar />
      {['paper', 'term', 'studies'].includes(focus?.type) && <Here compact />}
      <FocusBody key={scope} />
    </div>
  );
}
