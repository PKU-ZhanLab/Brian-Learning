import {SaveItem, ReadingButton} from './SaveItem.jsx';
import {useMemo, useState} from 'react';
import {useStore} from '../app/store.js';
import {openLearning} from '../app/learning.js';
import {useT} from '../app/i18n.js';
import {structuresForRoi} from '../data/curated.js';
import {useCurated} from './NotesTab.jsx';
import {studyTag} from '../engine/paperFilters.js';
import {CitationCount} from './PaperFilters.jsx';
import {readingRows, isSynthesis} from '../engine/reading.js';

export default function CuratedPapers({roi, topic, onReset}) {
  const {curated, status} = useCurated(),
    tick = useStore(s => s.atlasTick),
    t = useT();
  const context = useMemo(
    () => (curated ? readingRows(curated, structuresForRoi(curated, roi)) : null),
    [curated, roi, tick],
  );
  if (status === 'error')
    return (
      <p role="status" className="tab-lead">
        {t('notes.failed')}
      </p>
    );
  if (!context?.rows.length) return null;
  return <ReadingList key={topic} {...context} curated={curated} topic={topic} onReset={onReset} />;
}
function ReadingList({rows, guides, curated, topic, onReset}) {
  const lang = useStore(s => s.lang),
    zh = lang === 'zh',
    t = useT();
  const [method, select] = useState(''),
    [order, sort] = useState('recommended'),
    [limit, more] = useState(3);
  const matches = topic ? rows.filter(({paper}) => studyTag(paper, topic)) : rows;
  const ids = new Set(matches.map(({paper}) => paper.id));
  const related = guides.filter(g => g.readings.some(id => ids.has(id)));
  const guide = related.find(g => g.id === topic) || related[0];
  const methods = new Set(matches.flatMap(row => row.paper.modalities));
  const shown = matches.filter(
    ({paper: p}) => !method || (method === 'synthesis' ? isSynthesis(p) : p.modalities.includes(method)),
  );
  if (order === 'recommended' && guide && topic)
    shown.sort((a, b) => {
      const priority = row =>
        row.opposite ? 999 : guide.readings.includes(row.paper.id) ? guide.readings.indexOf(row.paper.id) : 998;
      return priority(a) - priority(b);
    });
  if (order !== 'recommended')
    shown.sort((a, b) => (order === 'year' ? b.ref.year - a.ref.year : (b.ref.cited ?? -1) - (a.ref.cited ?? -1)));
  if (!matches.length)
    return (
      <p className="paper-note">
        {zh ? '这项功能暂无区域精选。' : 'No curated reading for this topic.'}{' '}
        <button className="text-action" onClick={onReset}>
          {zh ? '全部功能' : 'All topics'}
        </button>
      </p>
    );
  return (
    <section className="curated">
      <h3 className="section-title">
        {t('papers.curated')}
        <small className="num">
          {Math.min(limit, shown.length)} / {shown.length}
        </small>
      </h3>
      {guide && (
        <button className="guide-inline text-action" onClick={() => openLearning('papers', 'guide:' + guide.id)}>
          {guide.question[lang]} ↗
        </button>
      )}
      <div className="paper-controls">
        <select
          aria-label={zh ? '整理文献排序' : 'Curated order'}
          value={order}
          onChange={e => {
            sort(e.target.value);
            more(3);
          }}
        >
          <option value="recommended">{zh ? '推荐阅读' : 'Recommended'}</option>
          <option value="citations">{zh ? '被引最多' : 'Most cited'}</option>
          <option value="year">{zh ? '最新发表' : 'Newest'}</option>
        </select>
        <select
          aria-label={t('papers.modality')}
          value={method}
          onChange={e => {
            select(e.target.value);
            more(3);
          }}
        >
          <option value="">{zh ? '全部方法' : 'All methods'}</option>
          {matches.some(row => isSynthesis(row.paper)) && (
            <option value="synthesis">{zh ? '综述与荟萃分析' : 'Reviews & meta-analyses'}</option>
          )}
          {[...methods]
            .filter(id => id !== 'review-mixed')
            .map(id => (
              <option key={id} value={id}>
                {curated.modalities[id]?.[lang] || id}
              </option>
            ))}
        </select>
      </div>
      {method && (
        <button className="text-action clear-papers" onClick={() => select('')}>
          {zh ? '清除方法筛选' : 'Clear method'}
        </button>
      )}
      <ul className="paper-list" data-list="curated">
        {shown.slice(0, limit).map(({paper, ref, region, match, opposite}) => {
          const url = ref.pmid
            ? 'https://pubmed.ncbi.nlm.nih.gov/' + ref.pmid + '/'
            : ref.doi
              ? 'https://doi.org/' + ref.doi
              : ref.url;
          const label = opposite ? (zh ? '对侧研究' : 'Opposite side') : paper.type[lang];
          const limitText = region.limits?.[lang] || paper.limits?.[lang];
          return (
            <li key={paper.id} className="curated-item">
              <details>
                <summary>
                  <span className="paper-meta">
                    <span className={'chip is-modality' + (opposite ? ' indirect' : '')}>{label}</span>
                    <span>
                      {ref.authors.split(',')[0]} · {ref.year}
                    </span>
                    <CitationCount n={ref.cited} />
                  </span>
                  <span className="paper-title">{ref.title}</span>
                </summary>
                <p>
                  {ref.authors} · {ref.journal} · {ref.year}
                </p>
                <div className="chips">
                  {paper.modalities.map(k => (
                    <span key={k} className="chip">
                      {curated.modalities[k][lang]}
                    </span>
                  ))}
                </div>
                <p className="curated-summary">{ref.summary[lang]}</p>
                {limitText && <p className="note-scope">{limitText}</p>}
                <a className="text-action" href={url} target="_blank" rel="noreferrer">
                  {ref.pmid ? 'PubMed ' + ref.pmid : zh ? '查看来源' : 'Source'} ↗
                </a>
                <div className="reading-row">
                  <ReadingButton item={'c:' + paper.id} />
                  <SaveItem item={'c:' + paper.id} label={ref.title} />
                </div>
              </details>
              {!match.direct && (
                <p className="paper-note">
                  {curated.structures[match.id].name[lang]} · {t('notes.share', {p: Math.round(match.share * 100)})}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {shown.length > 3 && (
        <button className="text-action" onClick={() => more(limit >= shown.length ? 3 : limit + 5)}>
          {limit >= shown.length
            ? zh
              ? '收起'
              : 'Show fewer'
            : t('papers.more', {n: Math.min(5, shown.length - limit)})}
        </button>
      )}
    </section>
  );
}
