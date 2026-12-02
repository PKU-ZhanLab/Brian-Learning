import {useEffect, useMemo, useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {addLayer, focusRegion, focusTerm, removeLayer, setCursor, setHover, useStore} from '../app/store.js';
import {atlasName, formatPoint, regionName, useT} from '../app/i18n.js';
import {termLabel} from '../app/terms.js';
import {getLoadedAtlas, labelAt} from '../data/registry.js';
import {getStudy} from '../engine/metaClient.js';

const LAYER_ID = 'points:paper';

export default function PaperView({pmid}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const activeAtlas = useStore(state => state.activeAtlas);
  const registry = useStore(state => state.registry);
  const tick = useStore(state => state.atlasTick);
  const [state, setState] = useState({status: 'loading'});
  const [attempt, setAttempt] = useState(0);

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
        addLayer({id: LAYER_ID, kind: 'points', title: result.paper.title, points: result.points, visible: true, opacity: 1, version: pmid});
      },
      () => alive && setState({status: 'error'}),
    );
    return () => {
      alive = false;
      removeLayer(LAYER_ID);
    };
  }, [pmid, attempt]);

  const layers = useStore(state => state.layers);
  const located = useMemo(() => {
    if (state.status !== 'ready') return null;
    // Of the atlases on show, read the peaks with the one that labels the most of them.
    const candidates = [activeAtlas, ...layers.filter(layer => layer.kind === 'atlas' && layer.visible).map(layer => layer.atlasId)];
    let best = null;
    for (const id of new Set(candidates)) {
      const loaded = getLoadedAtlas(id);
      if (!loaded) continue;
      const peaks = [];
      const counts = new Map();
      let outside = 0;
      for (let n = 0; n < state.points.length; n += 3) {
        const point = [state.points[n], state.points[n + 1], state.points[n + 2]];
        const regionId = labelAt(loaded, point[0], point[1], point[2]);
        const region = regionId ? loaded.byId.get(regionId) : null;
        if (region) counts.set(region, (counts.get(region) || 0) + 1);
        else outside++;
        peaks.push({point, region});
      }
      if (!best || outside < best.outside) best = {atlas: loaded, peaks, regions: [...counts.entries()].sort((a, b) => b[1] - a[1]), outside};
    }
    if (best) return best;
    const peaks = [];
    for (let n = 0; n < state.points.length; n += 3) peaks.push({point: [state.points[n], state.points[n + 1], state.points[n + 2]], region: null});
    return {atlas: null, peaks, regions: [], outside: peaks.length};
  }, [state, activeAtlas, layers, tick]);
  const atlas = located?.atlas || registry.byId.get(activeAtlas);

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
        {state.status === 'error' && <button className="btn" onClick={() => setAttempt(n => n + 1)}>{t('common.retry')}</button>}
      </section>
    );
  }

  const {paper, terms} = state;
  return (
    <section className="focus paper-head">
      <p className="focus-kind">
        <button className="icon-btn" onClick={() => history.back()} aria-label={t('common.back')} title={t('common.back')}><ArrowLeft size={15} /></button>
        <span><i style={{fontStyle: 'italic'}}>{paper.journal}</i> {paper.year || ''}</span>
      </p>
      <h2 className="focus-title">{paper.title}</h2>
      <p className="paper-authors">{paper.authors}</p>
      <p className="paper-links">
        <a href={`https://pubmed.ncbi.nlm.nih.gov/${paper.pmid}/`} target="_blank" rel="noreferrer">PubMed {paper.pmid}</a>
        {paper.doi && <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noreferrer">{t('paper.doi')}</a>}
      </p>

      <h3 className="section-title">
        {t('paper.regions')} {atlas ? atlasName(atlas, lang) : ''}
      </h3>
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
      {located.outside > 0 && atlas && <p className="muted" style={{fontSize: 'var(--t-small)'}}>{t('paper.unlabelled', {n: located.outside, atlas: atlas.short})}</p>}

      <h3 className="section-title">
        {t('paper.peaks')}
        <small>{t('paper.peaks.count', {n: located.peaks.length})}</small>
      </h3>
      <table className="peak-table">
        <tbody>
          {located.peaks.slice(0, 80).map(({point, region}, n) => (
            <tr key={n}>
              <td><button onClick={() => setCursor(point)}>{formatPoint(point)}</button></td>
              <td className="where">{region ? regionName(region, lang) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {located.peaks.length > 80 && <p className="muted" style={{fontSize: 'var(--t-small)', marginTop: 4}}>+{located.peaks.length - 80}</p>}

      {terms.length > 0 && (
        <>
          <h3 className="section-title">{t('paper.terms')}</h3>
          <div className="chips">
            {terms.map(term => (
              <button key={term.term} className="chip" onClick={() => focusTerm(term.term)}>{termLabel(term.term, lang)}</button>
            ))}
          </div>
        </>
      )}
      <p className="tab-foot">
        {t(`paper.space.${paper.space}`)}
        <br />
        {t('paper.auto')}
      </p>
    </section>
  );
}
