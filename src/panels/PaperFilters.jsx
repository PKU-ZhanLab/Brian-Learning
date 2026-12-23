import {useStore, setView} from '../app/store.js';
import {formatCount} from '../app/i18n.js';
import {functions, topicName} from '../engine/paperFilters.js';

export function usePaperFilters() {
  const state = useStore(s => s.paperFilters);
  const set = (k, v) => setView({paperFilters: {...state, [k]: v}});
  return {
    topic: state?.topic || '',
    sort: state?.sort || 'relevant',
    era: state?.era || '',
    setTopic: v => set('topic', v),
    setSort: v => set('sort', v),
    setEra: v => set('era', v),
    reset: () => setView({paperFilters: null}),
  };
}
export function CitationCount({n}) {
  const lang = useStore(s => s.lang);
  return (
    <span className="citation num">
      {n == null
        ? lang === 'zh'
          ? '被引未知'
          : 'Citations unavailable'
        : lang === 'zh'
          ? '被引 ' + formatCount(n, lang)
          : formatCount(n, lang) + (n === 1 ? ' citation' : ' citations')}
    </span>
  );
}

export function ImpactNote({date, topics = false}) {
  const zh = useStore(s => s.lang) === 'zh';
  return (
    <details className="paper-note">
      <summary>{zh ? '排序与收录范围' : 'Ranking and coverage'}</summary>
      <p>
        {zh
          ? '主题优先按题名是否含所选功能词、是否提及脑区英文名排序，再按被引数排。脑区名称匹配不区分侧别。'
          : 'Topic first prioritizes function terms in titles, then the English region name without laterality, then citation count.'}
      </p>
      <p>
        {zh
          ? '被引数来自 Europe PMC，统计截至 ' +
            date +
            '。它反映整篇论文受到的引用，较早发表的研究通常有更多积累。无法核实的记录排在最后。'
          : 'Europe PMC citations as of ' +
            date +
            ' refer to the whole paper. Older work has had longer to accumulate citations. Unavailable counts sort last.'}
      </p>
      <p>
        {zh
          ? 'Neurosynth v7 的坐标研究发表于 1997–2018 年。被引数、峰值数和发表时间都不能单独说明证据质量。'
          : 'Neurosynth v7 covers studies published in 1997–2018. Neither citations, peak counts nor recency alone measure study quality.'}
      </p>
      {topics && (
        <p>
          {zh
            ? '功能筛选依据整理标签或摘要词。一篇研究可属于多个主题，列表内只计一次。词语与峰值来自同一论文，未必属于同一实验对比。'
            : 'Topics use editorial tags or abstract terms. A study can match several topics, once per list. Its terms and peaks may describe different contrasts.'}
        </p>
      )}
      <a className="text-action" href="https://europepmc.org/Help#citedby" target="_blank" rel="noreferrer">
        {zh ? '引用数据来源' : 'Citation source'} ↗
      </a>
    </details>
  );
}
export function Topics({facets, value, onChange, focus}) {
  const lang = useStore(s => s.lang),
    zh = lang === 'zh';
  const keys = Object.keys(facets || {});
  if (!keys.length) return null;
  // Shortcuts orient readers to the current structure. All available
  // topics remain in the selector, including less common associations.
  const shortcuts = {
    'superior-frontal': ['working', 'motor', 'attention'],
    'rostral-middle-frontal': ['working', 'control', 'attention'],
    'caudal-middle-frontal': ['motor', 'working', 'control'],
    fusiform: ['face', 'visual', 'language'],
    hippocampus: ['memory', 'spatial', 'learning'],
    amygdala: ['limbic', 'face', 'memory'],
    'pars-opercularis': ['language', 'control', 'motor'],
    'posterior-cingulate': ['dmn', 'memory', 'social'],
    'superior-parietal': ['attention', 'working', 'spatial'],
    precentral: ['motor', 'touch', 'language'],
  };
  const preferred = shortcuts[focus?.replace(/-[lr]$/, '')] || [];
  const picked = [...new Set([...preferred.filter(k => keys.includes(k)), ...keys])].slice(0, 3);
  if (value && !picked.includes(value)) picked[Math.min(picked.length, 2)] = value;
  const words = functions.find(f => f[0] === value)?.[3];
  return (
    <div className="topic-filter">
      <div className="topic-row" role="group" aria-label={zh ? '按功能筛选' : 'Filter by function'}>
        {['', ...picked].map(k => (
          <button key={k} className="topic-pick" aria-pressed={k === value} onClick={() => onChange(k)}>
            {k ? topicName(k, lang) : zh ? '全部' : 'All'}
          </button>
        ))}
        {keys.length > 3 && (
          <select
            aria-label={zh ? '更多功能' : 'All functions'}
            className="function-more"
            value=""
            onChange={e => onChange(e.target.value)}
          >
            <option disabled value="">
              {zh ? '更多功能' : 'More topics'}
            </option>
            {keys.map(k => (
              <option key={k} value={k}>
                {topicName(k, lang)}
              </option>
            ))}
          </select>
        )}
      </div>
      {value && (
        <details className="paper-note">
          <summary>
            {topicName(value, lang)} · {zh ? '检索词' : 'Topic terms'}
          </summary>
          <p>{words.join(' · ')}</p>
        </details>
      )}
    </div>
  );
}
export function PaperFilters({sort, setSort, era, setEra, region = false}) {
  const zh = useStore(s => s.lang) === 'zh';
  return (
    <div className="paper-controls">
      <select aria-label={zh ? '坐标文献排序' : 'Study order'} value={sort} onChange={e => setSort(e.target.value)}>
        <option value="relevant">{zh ? '主题优先' : 'Topic first'}</option>
        <option value="citations">{zh ? '被引最多' : 'Most cited'}</option>
        <option value="year">{zh ? '最新发表' : 'Newest'}</option>
        <option value="oldest">{zh ? '最早发表' : 'Oldest'}</option>
        {region && <option value="peaks">{zh ? '区内峰值最多' : 'Most peaks here'}</option>}
      </select>
      <select aria-label={zh ? '发表年份' : 'Publication years'} value={era} onChange={e => setEra(e.target.value)}>
        <option value="">{zh ? '全部年份' : 'All years'}</option>
        <option value="late">2010–2018</option>
        <option value="2000s">2000–2009</option>
        <option value="early">1997–1999</option>
      </select>
    </div>
  );
}
