import {useMemo, useState} from 'react';
import papers from '../../data-sources/v5/recent.json';
import {setCursor, setState, useStore} from '../app/store.js';
import {downloadCsv} from '../engine/export.js';
import {refIndex} from '../engine/grid.js';
import {matchText} from '../engine/reading.js';

const source = (article, table) =>
  'https://pmc.ncbi.nlm.nih.gov/articles/' + article.pmcid + '/table/' + encodeURIComponent(table.id) + '/';

export default function RecentTables({roi, topic = '', search = ''}) {
  const zh = useStore(s => s.lang === 'zh');
  const [order, setOrder] = useState('year');
  const articles = useMemo(
    () =>
      papers
        .filter(
          p =>
            (!topic || p.topics.includes(topic)) &&
            matchText(search, [p.authorString, p.title, p.pmid, p.pmcid, p.doi, p.journalTitle, p.year]),
        )
        .map(p => {
          const rows = p.tables.flatMap(t =>
            t.points
              .filter(([, x, y, z]) => !roi || roi.mask[refIndex(x, y, z)])
              .map(([n, ...xyz]) => ({table: t, n, xyz})),
          );
          return {...p, rows};
        })
        .filter(p => p.rows.length)
        .sort((a, b) => (order === 'count' ? b.rows.length - a.rows.length : b.year - a.year)),
    [roi, topic, order, search],
  );
  if (!articles.length) return null;
  const count = articles.reduce((n, p) => n + p.rows.length, 0);
  function exportRows() {
    downloadCsv(
      [
        [
          'pmid',
          'doi',
          'year',
          'title',
          'source_table',
          'xml_row',
          'x',
          'y',
          'z',
          'space',
          'link',
          'license',
          'roi',
          'topic',
        ],
        ...articles.flatMap(p =>
          p.rows.map(r => [
            p.pmid,
            p.doi,
            p.year,
            p.title,
            r.table.name,
            r.n,
            ...r.xyz,
            'MNI',
            source(p, r.table),
            p.license,
            roi?.key,
            topic,
          ]),
        ),
      ],
      'neuroatlas-pmc-tables',
    );
  }
  return (
    <details className="disclosure recent-tables">
      <summary>
        {zh ? '开放原表选读' : 'Open tables'} · 2019–2025 · {articles.length}
        {zh ? ' 篇' : ' studies'} / {count}
        {zh ? ' 行' : ' rows'}
      </summary>
      <p>
        {zh
          ? '独立收录的 MNI 结果行。含不同对比和方向，不计入 Neurosynth。行号从 XML 表头开始。'
          : 'Selected MNI rows across contrasts and directions. Counted separately from Neurosynth. XML row numbers include headers.'}
      </p>
      <div className="papers-tools">
        <select
          className="field"
          aria-label={zh ? '开放原表排序' : 'Open table order'}
          value={order}
          onChange={e => setOrder(e.target.value)}
        >
          <option value="year">{zh ? '最新发表' : 'Newest'}</option>
          <option value="count">{zh ? '坐标行最多' : 'Most rows'}</option>
        </select>
        <button className="btn" onClick={exportRows}>
          CSV
        </button>
      </div>
      {articles.map(p => (
        <details key={p.pmid} className="disclosure">
          <summary>
            {p.year} · {p.authorString.split(',')[0]} · {p.rows.length}
            {zh ? ' 行' : ' rows'}
            <br />
            {p.title}
          </summary>
          <p>
            <a href={'https://doi.org/' + p.doi} target="_blank" rel="noreferrer">
              {p.journalTitle} ↗
            </a>{' '}
            · {p.license}
          </p>
          {p.tables.map(t => {
            const rows = p.rows.filter(r => r.table === t);
            return rows.length ? (
              <section key={t.id}>
                <a href={source(p, t)} target="_blank" rel="noreferrer">
                  {t.name} ↗
                </a>
                <div className="table-points">
                  {rows.map(r => (
                    <button
                      className="btn"
                      key={r.n}
                      onClick={() => {
                        if (!roi)
                          setState({
                            panel: null,
                            sheet: null,
                            parts: null,
                            spread: false,
                            inflated: false,
                            camera: null,
                            layout: 'both',
                          });
                        setCursor(r.xyz, {focus: !roi, push: true});
                      }}
                    >
                      #{r.n} · {r.xyz.join(', ')}
                    </button>
                  ))}
                </div>
              </section>
            ) : null;
          })}
        </details>
      ))}
    </details>
  );
}
