import {Scope} from './Scope.jsx';
import {useEffect, useMemo, useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {
  returnFromDetail,
  addLayer,
  focusRegion,
  pickingAtlas,
  setActiveAtlas,
  focusTerm,
  removeLayer,
  setCursor,
  setHover,
  useStore,
} from '../app/store.js';
import {atlasName, formatPoint, regionName, useT} from '../app/i18n.js';
import {termLabel} from '../app/terms.js';
import {getLoadedAtlas, labelAt} from '../data/registry.js';
import {SaveItem, ReadingButton} from './SaveItem.jsx';
import Notebook from './Notebook.jsx';
import {ReadingLinks} from './Sources.jsx';
import {publications} from '../data/publications.js';
import {getStudy} from '../engine/metaClient.js';

const LAYER_ID = 'points:paper';

export default function PaperView({pmid}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const scope = useStore(s => s.scope);
  const activeAtlas = useStore(state => state.activeAtlas);
  const tick = useStore(state => state.atlasTick);
  const registry = useStore(s => s.registry);
  const [state, setState] = useState({status: 'loading'});
  const [attempt, setAttempt] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const cursor = useStore(s => s.cursor);

  useEffect(() => {
    let alive = true;
    setState({status: 'loading'});
    getStudy(pmid).then(
      result => {
        if (!alive) return;
        if (result.missing) {
          setState({status: 'missing'});
          return;
        }
        setState({status: 'ready', ...result});
        if (result.paper.space === 'U' && scope !== 'explore') return;
        addLayer({
          id: LAYER_ID,
          kind: 'points',
          title: result.paper.title,
          points: result.points,
          visible: true,
          opacity: 1,
          version: pmid,
        });
      },
      () => alive && setState({status: 'error'}),
    );
    return () => {
      alive = false;
      removeLayer(LAYER_ID);
    };
  }, [pmid, attempt]);

  const layers = useStore(state => state.layers);
  const visible = layers.filter(layer => layer.kind === 'atlas' && layer.visible && layer.opacity > 0);
  const atlasId = pickingAtlas(layers, activeAtlas);
  const located = useMemo(() => {
    if (state.status !== 'ready') return null;
    // Switching to whichever atlas labels more peaks would silently
    // change the parcellation when following a paper from a selected ROI.
    const atlas = state.paper.space === 'U' && scope !== 'explore' ? null : getLoadedAtlas(atlasId);
    const peaks = [],
      counts = new Map();
    let outside = 0;
    for (let n = 0; n < state.points.length; n += 3) {
      const point = [state.points[n], state.points[n + 1], state.points[n + 2]];
      const region = atlas?.byId.get(labelAt(atlas, ...point));
      if (region) counts.set(region, (counts.get(region) || 0) + 1);
      else outside++;
      peaks.push({point, region});
    }
    return {atlas, peaks, regions: [...counts.entries()].sort((a, b) => b[1] - a[1]), outside};
  }, [state, scope, atlasId, tick]);
  const atlas = located?.atlas;

  if (state.status === 'loading') {
    return (
      <section className="focus" aria-busy="true">
        <div className="skeleton" style={{width: '30%'}} />
        <div className="skeleton" style={{width: '92%', height: 20, marginTop: 12}} />
        <div className="skeleton" style={{width: '70%', height: 20, marginTop: 6}} />
      </section>
    );
  }
  if (state.status === 'missing' || state.status === 'error') {
    return (
      <section className="focus">
        <p className="tab-lead">{state.status === 'missing' ? t('paper.missing', {pmid}) : t('toast.lit-failed')}</p>
        {state.status === 'error' && (
          <button className="btn" onClick={() => setAttempt(n => n + 1)}>
            {t('common.retry')}
          </button>
        )}
      </section>
    );
  }

  const {paper, terms} = state;
  const records = publications.filter(r => r.pmid === String(paper.pmid));
  const unplaced = paper.space === 'U' && scope !== 'explore';
  const shown = layers.some(l => l.id === LAYER_ID && l.visible);
  return (
    <section className="focus paper-head">
      <p className="focus-kind">
        <button className="icon-btn" onClick={returnFromDetail} aria-label={t('common.back')} title={t('common.back')}>
          <ArrowLeft size={15} />
        </button>
        <span>
          <i style={{fontStyle: 'italic'}}>{paper.journal}</i> {paper.year || ''}
        </span>
      </p>
      <h2 className="focus-title">{paper.title}</h2>
      <p className="paper-authors">{paper.authors}</p>
      <p className="paper-links">
        <a href={`https://pubmed.ncbi.nlm.nih.gov/${paper.pubmedId || paper.pmid}/`} target="_blank" rel="noreferrer">
          PubMed {paper.pubmedId || paper.pmid}
          {paper.pubmedId !== paper.pmid ? ' · Neurosynth ' + paper.pmid : ''}
        </a>
        {paper.doi && (
          <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noreferrer">
            {t('paper.doi')}
          </a>
        )}
      </p>

      <div className="reading-row">
        <ReadingButton item={'p:' + pmid} />
        <SaveItem item={'p:' + pmid} label={'PMID ' + pmid} />
      </div>
      <Scope />
      <p className="tab-foot source-info">
        {unplaced ? t('entry.unknown') : t('paper.space.' + paper.space)} · {t('entry.auto')}
      </p>
      {records.length > 0 && <ReadingLinks records={records} />}
      <Notebook paper={paper} />
      {!unplaced && (
        <div className="paper-atlas">
          <h3 className="section-title">{!atlasId ? t('layers.empty') : t('paper.regions')}</h3>
          {visible.length > 1 ? (
            <select
              className="field"
              value={atlasId}
              aria-label={t('paper.regions')}
              onChange={e => setActiveAtlas(e.target.value)}
            >
              {visible.map(layer => (
                <option key={layer.atlasId} value={layer.atlasId}>
                  {atlasName(registry.byId.get(layer.atlasId), lang)}
                </option>
              ))}
            </select>
          ) : (
            atlasId && <span>{atlasName(registry.byId.get(atlasId), lang)}</span>
          )}
        </div>
      )}
      {located.regions.length > 0 && (
        <table className="overlap-table" onPointerLeave={() => setHover(null)}>
          <tbody>
            {located.regions.slice(0, 10).map(([region, count]) => (
              <tr key={region.id} onPointerEnter={() => setHover({atlasId: atlas.id, regionId: region.id})}>
                <th scope="row">
                  <button className="link-row" onClick={() => focusRegion(atlas.id, region.id)}>
                    <i className="swatch" style={{background: `rgb(${region.color.join(',')})`}} />
                    <span>{regionName(region, lang)}</span>
                  </button>
                </th>
                <td className="num">{count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {located.outside > 0 && atlas && (
        <p className="muted" style={{fontSize: 'var(--t-small)'}}>
          {t('paper.unlabelled', {n: located.outside, atlas: atlas.short})}
        </p>
      )}

      <h3 className="section-title">
        {t('paper.peaks')}
        <small>
          {unplaced
            ? located.peaks.length
            : shown
              ? t('paper.peaks.count', {n: located.peaks.length})
              : t('entry.peaksHidden')}
        </small>
      </h3>
      <table className="peak-table">
        <tbody>
          {located.peaks.slice(0, showAll ? undefined : 80).map(({point, region}, n) => (
            <tr key={n}>
              <td>
                <button
                  disabled={unplaced}
                  aria-current={point.every((v, n) => Math.abs(cursor[n] - v) < 0.05) ? 'location' : undefined}
                  onClick={() => setCursor(point)}
                >
                  {formatPoint(point)}
                </button>
              </td>
              <td className="where">{region ? regionName(region, lang) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!showAll && located.peaks.length > 80 && (
        <button className="btn" onClick={() => setShowAll(true)}>
          {t('entry.showAll', {n: located.peaks.length - 80})}
        </button>
      )}

      {terms.length > 0 && (
        <>
          <h3 className="section-title">{t('paper.terms')}</h3>
          <div className="chips">
            {terms.map(term => (
              <button key={term.term} className="chip" onClick={() => focusTerm(term.term)}>
                {termLabel(term.term, lang)}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
