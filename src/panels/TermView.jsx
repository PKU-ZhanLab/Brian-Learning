import {useEffect, useMemo, useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {addLayer, focusRegion, removeLayer, setHover, useStore} from '../app/store.js';
import {useDebounced} from '../app/hooks.js';
import {atlasName, formatCount, regionName, useT} from '../app/i18n.js';
import {termZh} from '../app/terms.js';
import {getLoadedAtlas, refLabels} from '../data/registry.js';
import {REF_SIZE} from '../engine/grid.js';
import {termMap, termPapers} from '../engine/metaClient.js';
import PaperItem from './PaperItem.jsx';

const LAYER_ID = 'map:term';
const PAGE = 20;

export default function TermView({term}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const activeAtlas = useStore(state => state.activeAtlas);
  const registry = useStore(state => state.registry);
  const tick = useStore(state => state.atlasTick);
  const layers = useStore(state => state.layers);
  const [state, setState] = useState({status: 'loading'});
  const [papers, setPapers] = useState(null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [attempt, setAttempt] = useState(0);
  const text = useDebounced(query, 200);

  useEffect(() => {
    let alive = true;
    setState({status: 'loading'});
    termMap(term).then(
      result => {
        if (!alive) return;
        if (result.missing) {
          setState({status: 'missing'});
          return;
        }
        const threshold = result.threshold ?? Math.max(3.3, result.max * 0.5);
        setState({status: 'ready', ...result, threshold});
        addLayer({id: LAYER_ID, kind: 'map', title: term, data: result.data, threshold, max: Math.max(result.max, threshold + 1), opacity: 0.9, cmap: 'hot', visible: true, version: term});
      },
      () => alive && setState({status: 'error'}),
    );
    return () => {
      alive = false;
      removeLayer(LAYER_ID);
    };
  }, [term, attempt]);

  useEffect(() => {
    let alive = true;
    termPapers(term, {query: text, limit}).then(result => alive && setPapers(result), () => {});
    return () => {
      alive = false;
    };
  }, [term, text, limit]);

  const layerThreshold = layers.find(layer => layer.id === LAYER_ID)?.threshold;
  const threshold = layerThreshold ?? state.threshold;
  const atlas = registry.byId.get(activeAtlas);
  const regions = useMemo(() => {
    const loaded = getLoadedAtlas(activeAtlas);
    if (state.status !== 'ready' || !loaded) return [];
    const labels = refLabels(loaded);
    const above = new Uint32Array(loaded.maxId + 1);
    const size = new Uint32Array(loaded.maxId + 1);
    const peak = new Float32Array(loaded.maxId + 1);
    for (let i = 0; i < REF_SIZE; i++) {
      const id = labels[i];
      if (!id) continue;
      size[id]++;
      const z = state.data[i];
      if (z >= threshold) above[id]++;
      if (z > peak[id]) peak[id] = z;
    }
    const rows = [];
    for (const region of loaded.regions) {
      if (!above[region.id]) continue;
      const share = above[region.id] / size[region.id];
      if (share < 0.05 && above[region.id] < 12) continue;
      rows.push({region, share, peak: peak[region.id]});
    }
    rows.sort((a, b) => b.share - a.share || b.peak - a.peak);
    return rows.slice(0, 10);
  }, [state, activeAtlas, threshold, tick]);

  if (state.status === 'missing' || state.status === 'error') {
    return (
      <section className="focus">
        <p className="tab-lead">{state.status === 'missing' ? t('term.missing', {term}) : t('toast.lit-failed')}</p>
        {state.status === 'error' && <button className="btn" onClick={() => setAttempt(n => n + 1)}>{t('common.retry')}</button>}
      </section>
    );
  }

  const zh = lang === 'zh' ? termZh(term) : '';
  return (
    <section className="focus">
      <p className="focus-kind">
        <button className="icon-btn" onClick={() => history.back()} aria-label={t('common.back')} title={t('common.back')}><ArrowLeft size={15} /></button>
        {t('term.title')}
      </p>
      <h2 className="focus-title term-word">{term}</h2>
      {zh && <p className="focus-alt" style={{fontStyle: 'normal'}}>{zh}</p>}
      {state.status === 'loading' ? (
        <p className="tab-lead" style={{marginTop: 12}} role="status">{t('term.computing')}</p>
      ) : (
        <>
          <dl className="focus-facts">
            <div><dt>{t('search.papers')}</dt><dd className="num">{formatCount(state.studies, lang)}</dd></div>
            <div><dt>{t('term.peak')}</dt><dd className="num">{state.max.toFixed(1)}</dd></div>
            <div><dt>FDR q &lt; 0.01</dt><dd className="num">|z| ≥ {state.threshold.toFixed(1)}</dd></div>
          </dl>
          <p className="tab-lead" style={{marginTop: 12}}>{t('term.map')}</p>

          <h3 className="section-title">{t('term.regions', {atlas: atlas ? atlas.short : ''})}</h3>
          {regions.length === 0 && <p className="muted">—</p>}
          {regions.length > 0 && (
            <table className="overlap-table" onPointerLeave={() => setHover(null)}>
              <thead>
                <tr>
                  <th scope="col">{atlas ? atlasName(atlas, lang) : ''}</th>
                  <th scope="col" className="num">≥ {threshold.toFixed(1)}</th>
                  <th scope="col" className="num">{t('term.peak')}</th>
                </tr>
              </thead>
              <tbody>
                {regions.map(row => (
                  <tr key={row.region.id} onPointerEnter={() => setHover({atlasId: activeAtlas, regionId: row.region.id})}>
                    <th scope="row">
                      <button className="link-row" onClick={() => focusRegion(activeAtlas, row.region.id)}>
                        <i className="swatch" style={{background: `rgb(${row.region.color.join(',')})`}} />
                        <span>{regionName(row.region, lang)}</span>
                      </button>
                    </th>
                    <td className="num"><span className="bar-cell" style={{'--w': `${Math.round(row.share * 100)}%`}}>{Math.round(row.share * 100)}%</span></td>
                    <td className="num">{row.peak.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      <h3 className="section-title">
        {t('term.papers')}
        {papers && <small className="num">{formatCount(papers.total, lang)}</small>}
      </h3>
      <div className="papers-tools">
        <input className="field" type="search" value={query} placeholder={t('papers.filter')} aria-label={t('papers.filter')} onChange={event => { setQuery(event.target.value); setLimit(PAGE); }} />
      </div>
      {papers && (
        <>
          <ul className="paper-list">
            {papers.papers.map(paper => <li key={paper.pmid}><PaperItem paper={paper} /></li>)}
          </ul>
          {papers.total > papers.papers.length && (
            <button className="btn" style={{marginTop: 10}} onClick={() => setLimit(value => value + PAGE * 2)}>
              {t('papers.more', {n: Math.min(PAGE * 2, papers.total - papers.papers.length)})}
            </button>
          )}
        </>
      )}
      <p className="tab-foot">{t('fn.caveat')}</p>
    </section>
  );
}
