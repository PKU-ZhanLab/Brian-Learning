import RecentTables from './RecentTables.jsx';
import {Scope} from './Scope.jsx';
import {useEffect, useState} from 'react';
import {Download} from 'lucide-react';
import {useStore} from '../app/store.js';
import {useDebounced, useLatest} from '../app/hooks.js';
import {formatCount, useT} from '../app/i18n.js';
import {downloadCsv} from '../engine/export.js';
import {roiPapers, roiPmids} from '../engine/metaClient.js';
import PaperItem from './PaperItem.jsx';
import {usePaperFilters, Topics, PaperFilters, ImpactNote} from './PaperFilters.jsx';
import CuratedPapers from './CuratedPapers.jsx';

const PAGE = 5;

export default function PapersTab({roi}) {
  const t = useT();
  const scope = useStore(s => s.scope);
  const lang = useStore(state => state.lang);
  const [query, setQuery] = useState('');
  const {sort, setSort, era, setEra, topic, setTopic, reset} = usePaperFilters();
  const zh = lang === 'zh';
  const [limit, setLimit] = useState(PAGE);
  const [state, setState] = useState({status: 'loading', key: ''});
  const key = roi.key;
  const text = useDebounced(query, 200);
  const roiRef = useLatest(roi);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => setLimit(PAGE), [key, text, sort, topic, era]);
  useEffect(() => {
    const current = roiRef.current;
    if (current.key !== key) return undefined;
    let alive = true;
    setState(previous => ({...previous, status: 'loading'}));
    roiPapers(current, {
      query: text,
      sort,
      topic,
      era,
      regionName: current.atlas?.custom ? '' : current.region?.name,
      limit,
    }).then(
      result => alive && setState({status: 'ready', key, result, topic, era, sort, text}),
      () => alive && setState({status: 'error', key}),
    );
    return () => {
      alive = false;
    };
  }, [key, text, sort, topic, era, limit, roiRef, attempt]);

  const exportCsv = async () => {
    let rows;
    try {
      rows = await roiPmids(roi, {query, sort, topic, era, regionName: roi.atlas?.custom ? '' : roi.region?.name});
    } catch {
      setState({status: 'error', key: roi.key});
      return;
    }
    downloadCsv(
      [
        [
          'pmid',
          'doi',
          'year',
          'journal',
          'authors',
          'title',
          'peaks_in_roi',
          'reported_space',
          'scope',
          'roi',
          'lookup_grid_mm',
          'mask_sha256',
          'function_filter',
          'year_range',
          'query',
          'sort_by',
          'epmc_citations',
          'citation_date',
          'current_pubmed_id',
          'title_match',
        ],
        ...rows.map(row => [
          row.pmid,
          row.doi,
          row.year,
          row.journal,
          row.authors,
          row.title,
          row.hits,
          row.space,
          scope,
          roi.key,
          2,
          roi.atlas?.sha256 || '',
          topic,
          {early: '1997–1999', '2000s': '2000–2009', late: '2010–2018'}[era] || '',
          query,
          sort,
          row.cited ?? '',
          result.citationDate,
          row.pubmedId,
          ['', 'region', 'function', 'both'][row.titleMatch] || '',
        ]),
      ],
      `neuroatlas-papers-${roi.key.replace(/[^a-z0-9]+/gi, '-')}`,
    );
  };

  const filters = (
    <Topics focus={roi.region?.concept} facets={state.result?.facets} value={topic} onChange={setTopic} />
  );
  const reading = <CuratedPapers roi={roi} topic={topic} onReset={() => setTopic('')} />;
  if (state.key === roi.key && state.status === 'error') {
    return (
      <div>
        {filters}
        {reading}
        <RecentTables roi={roi} topic={topic} search={text} />
        <p className="muted">{t('toast.lit-failed')}</p>
        <button className="btn" style={{marginTop: 10}} onClick={() => setAttempt(n => n + 1)}>
          {t('common.retry')}
        </button>
      </div>
    );
  }

  const result = state.key === roi.key ? state.result : null;
  const stale =
    state.status !== 'ready' ||
    state.key !== roi.key ||
    state.topic !== topic ||
    state.era !== era ||
    state.text !== query ||
    state.sort !== sort;
  return (
    <div>
      {filters}
      {reading}
      <RecentTables roi={roi} topic={topic} search={text} />
      <Scope />
      <h3 className="section-title">
        {t('papers.auto')}
        {result && (
          <small className="num">
            {formatCount(result.total, lang)}
            {topic || text || era ? ' / ' + formatCount(result.all, lang) : ''}
          </small>
        )}
      </h3>
      {!result && (
        <div aria-busy="true">
          {[90, 70, 84, 60].map((width, n) => (
            <div key={n} className="skeleton" style={{width: `${width}%`, margin: '12px 0'}} />
          ))}
        </div>
      )}
      {result && result.all === 0 && <p className="tab-lead">{t('papers.none')}</p>}
      {result && result.all > 0 && (
        <div style={stale ? {opacity: 0.55} : undefined} aria-busy={stale}>
          <PaperFilters region sort={sort} setSort={setSort} era={era} setEra={setEra} />
          <div className="papers-tools">
            <input
              className="field"
              type="search"
              value={query}
              placeholder={t('papers.filter')}
              aria-label={t('papers.filter')}
              onChange={event => setQuery(event.target.value)}
            />
            <button
              className="icon-btn"
              onClick={exportCsv}
              disabled={stale || query !== text || !result.total}
              title={t('papers.csv')}
              aria-label={t('papers.csv')}
            >
              <Download size={15} strokeWidth={1.8} />
            </button>
          </div>
          <ImpactNote date={result.citationDate} topics />
          {(query || era || topic) && (
            <button
              className="text-action clear-papers"
              onClick={() => {
                reset();
                setQuery('');
              }}
            >
              {zh ? '清除筛选' : 'Clear filters'}
            </button>
          )}
          {result.total === 0 && (
            <p className="muted" role="status">
              {t('papers.noMatch')}
            </p>
          )}
          <ul className="paper-list" inert={stale}>
            {result.papers.map(paper => (
              <li key={paper.pmid}>
                <PaperItem paper={paper} />
              </li>
            ))}
          </ul>
          {result.total > result.papers.length && (
            <button className="btn" style={{marginTop: 10}} onClick={() => setLimit(value => value + PAGE * 2)}>
              {t('papers.more', {n: formatCount(Math.min(PAGE * 2, result.total - result.papers.length), lang)})}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
