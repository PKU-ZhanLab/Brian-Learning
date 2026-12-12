import {useEffect, useState} from 'react';
import {Download, Layers, Search, ArrowUpRight} from 'lucide-react';
import {getStudy, searchLiterature} from '../engine/metaClient.js';
import {useDebounced} from '../app/hooks.js';
import {setState, setFocus, focusPaper, useStore, addLayer, removeLayer, setCursor} from '../app/store.js';
import {pickText, mobilePanel, openLearning} from '../app/learning.js';
import {publications} from '../data/publications.js';
import {studyColor, canPlace, matchText} from '../engine/reading.js';
import {downloadCsv} from '../engine/export.js';
import {useT, formatPoint} from '../app/i18n.js';
import {Reference} from './NotesTab.jsx';
import {ReadingButton, SaveItem} from './SaveItem.jsx';
import {Scope} from './Scope.jsx';

export function Books({ids, curated, lang}) {
  const zh = lang === 'zh';
  return (
    <ul className="book-list">
      {ids.map(id => {
        const paper = curated.papers.find(p => p.id === id);
        const ref = curated.references[paper?.ref];
        if (!ref) return null;
        return (
          <li key={id}>
            <div className="paper-meta">
              <Reference reference={ref} /> ·{' '}
              {paper.modalities.map(k => curated.modalities[k]?.[lang] || k).join(' / ')}
            </div>
            <b className="book-title">{ref.title}</b>
            <div className="reading-row">
              <details>
                <summary>{zh ? '研究与局限' : 'Study and limits'}</summary>
                <p>{ref.summary[lang]}</p>
                <p className="tab-foot">{paper.population?.[lang]}</p>
                {paper.regions.length > 0 && (
                  <p>
                    {zh ? '阅读关联' : 'Reading links'} ·{' '}
                    {paper.regions.map(r => curated.structures[r.structure]?.name[lang]).join(zh ? '、' : ', ')}
                  </p>
                )}
              </details>
              <ReadingButton item={'c:' + id} />
              <SaveItem item={'c:' + id} label={ref.title} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function open(key) {
  const id = key.slice(2);
  if (key.startsWith('p:')) focusPaper(+id);
  else if (key.startsWith('e:')) setFocus({type: 'sources', id});
  else return openLearning('papers', key);
  setState({panel: null, sheet: mobilePanel()});
}

function useStudies(ids) {
  const [attempt, retry] = useState(0),
    [data, update] = useState({});
  const key = ids.join(',');
  useEffect(() => {
    let alive = true;
    if (!key) {
      update({});
      return;
    }
    Promise.all(
      key.split(',').map(async pmid => {
        try {
          return [pmid, await getStudy(+pmid)];
        } catch {
          return [pmid, {error: true}];
        }
      }),
    ).then(items => {
      if (alive) update(Object.fromEntries(items));
    });
    return () => {
      alive = false;
    };
  }, [key, attempt]);
  return [
    data,
    () => {
      update({});
      retry(n => n + 1);
    },
  ];
}
const translated = (v, lang) => v?.[lang] || '';
export function comparisonRow(key, curated, db, scope, lang, t) {
  const zh = lang === 'zh',
    id = key.slice(2);
  if (key.startsWith('e:')) {
    const r = publications.find(p => p.id === id);
    if (!r) return null;
    return {
      title: r.title + ' · ' + pickText(r.label, lang),
      type: zh ? '原文整理' : 'Fixed result',
      method: r.method,
      finding: pickText(r.finding, lang),
      coordinates: r.reported.map(([name, ...xyz]) => name + '  ' + formatPoint(xyz)).join(' / ') + ' mm',
      limits: t('entry.shape'),
      source: 'https://doi.org/' + r.doi,
      tables: r.tables,
      pmid: r.pmid,
    };
  }
  if (key.startsWith('c:')) {
    const p = curated.papers.find(p => p.id === id),
      ref = curated.references[p?.ref];
    if (!p || !ref) return null;
    const method = p.modalities.map(k => curated.modalities[k]?.[lang] || k).join(' / ');
    return {
      title: ref.title,
      type: translated(p.type, lang),
      authors: ref.authors + ' · ' + ref.year,
      method,
      sample: translated(p.population, lang),
      finding: translated(ref.summary, lang),
      pmid: ref.pmid,
      coordinates: [...new Set(p.regions.map(r => translated(curated.structures[r.structure]?.name, lang)))].join(
        zh ? '、' : ', ',
      ),
      limits:
        translated(p.strength, lang) +
        ' · ' +
        (zh ? '解剖关联仅用于阅读，未投影坐标。' : 'Anatomical reading links only. No projected coordinates.'),
      source: ref.doi
        ? 'https://doi.org/' + ref.doi
        : ref.pmid
          ? 'https://pubmed.ncbi.nlm.nih.gov/' + ref.pmid + '/'
          : ref.url,
    };
  }
  const data = db[id],
    p = data?.paper;
  if (!p) return null;
  return {
    title: p.title,
    type: 'Neurosynth v7',
    authors: [p.authors, p.year].filter(Boolean).join(' · '),
    source: 'https://pubmed.ncbi.nlm.nih.gov/' + id + '/',
    pmid: id,
    coordinates:
      (zh ? '峰值数 ' : 'Peaks ') +
      data.points.length / 3 +
      ' · ' +
      (p.space === 'T' ? 'Talairach → MNI' : p.space === 'M' ? 'MNI' : zh ? '空间未注明' : 'Space unknown'),
    limits: canPlace(p, scope) ? t('paper.space.' + p.space) + ' · ' + t('entry.auto') : t('entry.unknown'),
    projected: canPlace(p, scope) && data.points.length > 0,
  };
}
function Comparison({curated, lang, reading}) {
  const t = useT(),
    zh = lang === 'zh',
    scope = useStore(s => s.scope);
  const [db, retry] = useStudies(reading.filter(k => k.startsWith('p:')).map(k => k.slice(2)));
  const rows = reading.map(key => comparisonRow(key, curated, db, scope, lang, t));
  const pmids = rows.filter(r => r?.projected).map(r => Number(r.pmid));
  const fields = [
    ['type', zh ? '证据来源' : 'Source type'],
    ['authors', zh ? '作者与年份' : 'Authors & year'],
    ['method', zh ? '方法' : 'Method'],
    ['sample', zh ? '研究对象' : 'Sample'],
    ['finding', zh ? '研究发现' : 'Finding'],
    ['coordinates', zh ? '位置或阅读关联' : 'Location or reading links'],
    ['limits', zh ? '解读范围' : 'Limits'],
  ];
  const exportTable = () =>
    downloadCsv(
      [
        ['Title', ...fields.map(f => f[1]), 'URL', 'Tables'],
        ...rows.map(r => [r.title, ...fields.map(([id]) => r[id] || ''), r.source, r.tables?.join(' ') || '']),
      ],
      'neuroatlas-reading',
    );
  const columns = reading.length;
  const repeated = rows.map(r => r?.pmid && String(r.pmid)).filter(Boolean);
  return (
    <section className="paper-comparison">
      <div className="reading-row">
        <h3>
          {zh ? '论文对照' : 'Paper comparison'} · {columns}/3
        </h3>
        {pmids.length > 1 && (
          <button
            className="btn btn-primary"
            onClick={() => {
              setFocus({type: 'studies', ids: pmids});
              setState({panel: null, sheet: mobilePanel()});
            }}
          >
            <Layers size={15} />
            {zh ? '叠加峰值' : 'Overlay peaks'} ({pmids.length})
          </button>
        )}
        <button className="btn" disabled={rows.some(r => !r)} onClick={exportTable}>
          <Download size={14} /> CSV
        </button>
      </div>
      {columns === 1 && (
        <p className="shelf-hint">{zh ? '从下方再选一篇论文进行对照。' : 'Choose another paper below to compare.'}</p>
      )}
      {columns > 1 && new Set(repeated).size !== repeated.length && (
        <p className="notice">
          {zh
            ? '多项来自同一篇论文，不能当作独立研究计数。'
            : 'Some entries are from the same paper. Do not count them as independent studies.'}
        </p>
      )}
      <div className="paper-scroll" tabIndex={0} aria-label={zh ? '对照表' : 'Comparison table'} role="region">
        <table
          aria-label={zh ? '分项对照' : 'Comparison by field'}
          className="study-grid"
          style={{'--columns': columns}}
        >
          <thead>
            <tr>
              <th scope="col">{zh ? '条目' : 'Entry'}</th>
              {rows.map((r, i) => {
                const key = reading[i],
                  data = db[key.slice(2)];
                return (
                  <th scope="col" key={key}>
                    <b>{String.fromCharCode(65 + i)} · </b>
                    {r ? (
                      <>
                        <button className="text-action" onClick={() => open(key)}>
                          {r.title}
                        </button>
                        <div className="study-links">
                          <a href={r.source} target="_blank" rel="noreferrer">
                            {zh ? '原文' : 'Source'} ↗
                          </a>
                          {r.tables?.map((href, n) => (
                            <a key={href} href={href} target="_blank" rel="noreferrer">
                              {t('entry.raw')} {n + 1} ↗
                            </a>
                          ))}
                        </div>
                      </>
                    ) : data?.error ? (
                      <button onClick={retry}>{t('common.retry')}</button>
                    ) : data?.missing || !key.startsWith('p:') ? (
                      zh ? (
                        '缺少条目'
                      ) : (
                        'Record unavailable'
                      )
                    ) : (
                      t('common.loading')
                    )}
                    <ReadingButton item={key} compact />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {fields
              .filter(([id]) => rows.some(r => r?.[id]))
              .map(([id, label]) => (
                <tr key={id}>
                  <th scope="row">{label}</th>
                  {rows.map((r, i) => (
                    <td key={reading[i]} data-column={String.fromCharCode(65 + i)}>
                      {r?.[id] || '—'}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="tab-foot">
        {zh
          ? '— 表示当前记录未提供。两篇以上可定位的 Neurosynth 研究可叠加峰值。'
          : '— indicates missing information. Select two or more spatially eligible Neurosynth papers to overlay peaks.'}
      </p>
    </section>
  );
}
export function PaperDesk({curated, lang}) {
  const zh = lang === 'zh',
    reading = useStore(s => s.reading),
    detail = useStore(s => s.detail);
  const [q, query] = useState(''),
    [method, choose] = useState(''),
    [limit, more] = useState(8);
  const [matches, show] = useState({}),
    [attempt, retry] = useState(0);
  const needle = useDebounced(q.trim(), 200);
  useEffect(() => {
    if (needle.length < 2) return;
    let alive = true;
    searchLiterature(needle).then(
      r => {
        if (alive) show({needle, items: r.papers});
      },
      () => {
        if (alive) show({needle, error: true});
      },
    );
    return () => {
      alive = false;
    };
  }, [needle, attempt]);
  const overlay = useStore(s => (s.focus?.type === 'studies' ? s.focus.ids : null));
  if (detail === 'overlay' && overlay) {
    return (
      <>
        <div className="reading-row">
          <span>{zh ? '当前图上的研究' : 'Studies on this view'}</span>
          <button className="text-action" onClick={() => openLearning('papers')}>
            {zh ? '项目中的对照' : 'Project comparison'} ({reading.length})
          </button>
        </div>
        <Comparison curated={curated} lang={lang} reading={overlay.map(id => 'p:' + id)} />
      </>
    );
  }
  const ids = curated.papers
    .filter(p => {
      const r = curated.references[p.ref];
      return (
        (!method || p.modalities.includes(method)) &&
        matchText(q, [
          r.title,
          r.authors,
          r.doi,
          r.pmid,
          r.year,
          r.summary.zh,
          r.summary.en,
          ...p.regions.flatMap(r => Object.values(curated.structures[r.structure]?.name || {})),
        ])
      );
    })
    .map(p => p.id);
  if (detail?.startsWith('c:'))
    return (
      <>
        <button className="text-action" onClick={() => openLearning('papers')}>
          {zh ? '返回对照' : 'Back to comparison'}
        </button>
        <Books curated={curated} lang={lang} ids={[detail.slice(2)]} />
      </>
    );
  const records = publications.filter(
    r => (!method || r.method === method) && matchText(q, [r.title, r.tags, r.doi, r.pmid, ...r.label]),
  );
  return (
    <>
      {!!reading.length && <Comparison curated={curated} reading={reading} lang={lang} />}
      {!reading.length && (
        <div className="paper-empty">
          <h3>{zh ? '读懂研究之间的差异' : 'Compare the evidence'}</h3>
          <p>
            {zh
              ? '选两到三项，并排核对方法、研究对象、发现和局限。'
              : 'Choose two or three records to compare methods, samples, findings and limitations.'}
          </p>
          <button className="btn" onClick={() => setState({reading: ['e:axelrod2015-rffa', 'e:axelrod2015-lffa']})}>
            {zh ? '示例 · 左右 FFA' : 'Example · Left and right FFA'}
          </button>
          <button
            className="btn"
            onClick={() => setState({reading: ['c:kanwisher1997', 'c:liu2002', 'c:parvizi2012']})}
          >
            {zh ? '示例 · 面孔研究的三种方法' : 'Example · Three methods for faces'}
          </button>
        </div>
      )}
      <div className="hub-filters">
        <label className="hub-search">
          <Search size={16} />
          <input
            type="search"
            placeholder={zh ? '搜作者、脑区、主题或 PMID' : 'Author, region, topic or PMID'}
            aria-label={zh ? '查找对照论文' : 'Find papers to compare'}
            value={q}
            onChange={e => {
              query(e.target.value);
              more(8);
            }}
          />
        </label>
        <select
          aria-label={zh ? '论文方法' : 'Study method'}
          value={method}
          onChange={e => {
            choose(e.target.value);
            more(8);
          }}
        >
          <option value="">{zh ? '全部方法' : 'All methods'}</option>
          {Object.entries(curated.modalities)
            .filter(([k]) => curated.papers.some(p => p.modalities.includes(k)))
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v[lang]}
              </option>
            ))}
        </select>
      </div>
      {!method && q.trim().length >= 2 && (
        <>
          <h4 className="section-title">Neurosynth v7</h4>
          {matches.needle !== q.trim() ? (
            zh ? (
              '检索中…'
            ) : (
              'Searching…'
            )
          ) : matches.error ? (
            <button className="btn" onClick={() => retry(attempt + 1)}>
              {zh ? '重新检索' : 'Search again'}
            </button>
          ) : matches.items?.length ? (
            matches.items.map(p => (
              <div className="reading-row candidate" key={p.pmid} data-pmid={p.pmid}>
                <button className="text-action" onClick={() => open('p:' + p.pmid)}>
                  {p.title} · {p.year}
                </button>
                <ReadingButton item={'p:' + p.pmid} compact />
              </div>
            ))
          ) : (
            <p className="tab-foot">
              {zh ? '没有匹配题录，试试英文关键词。' : 'No matching records. Try a different keyword.'}
            </p>
          )}
        </>
      )}
      {records.length > 0 && <h4 className="section-title">{zh ? '原文结果' : 'Original findings'}</h4>}
      {records.map(r => (
        <div className="reading-row candidate" key={r.id}>
          <button className="text-action" onClick={() => open('e:' + r.id)}>
            {pickText(r.label, lang)} · {r.title}
          </button>
          <ReadingButton item={'e:' + r.id} compact />
        </div>
      ))}
      <h4 className="section-title">
        {zh ? '整理文献' : 'Curated reading'} · {ids.length}
      </h4>
      <Books ids={ids.slice(0, limit)} curated={curated} lang={lang} />
      {ids.length > limit && (
        <button className="btn" onClick={() => more(limit + 12)}>
          {zh ? '更多文献' : 'Show more'}
        </button>
      )}
    </>
  );
}
export function MultiStudy({ids}) {
  const lang = useStore(s => s.lang),
    zh = lang === 'zh',
    scope = useStore(s => s.scope),
    t = useT();
  const [db, retry] = useStudies(ids);
  const current = ids.map(id => db[id]);
  const ready = current.every(r => r?.paper);
  const version = ids.join(',');
  const cursor = useStore(s => s.cursor);
  const shown = useStore(s => s.layers.some(l => l.id === 'points:paper' && l.version === version && l.visible));
  useEffect(() => {
    if (!ready) return;
    const points = [],
      colors = [];
    ids.forEach((id, i) => {
      const r = db[id];
      if (!canPlace(r.paper, scope)) return;
      for (let a = 0; a < r.points.length; a += 3) {
        points.push(r.points[a], r.points[a + 1], r.points[a + 2]);
        colors.push(studyColor[i]);
      }
    });
    if (!points.length) return;
    addLayer({
      kind: 'points',
      id: 'points:paper',
      title: 'PMID ' + ids.filter(id => canPlace(db[id].paper, scope)).join(' · '),
      points,
      colors,
      opacity: 1,
      visible: true,
      version,
    });
    return () => removeLayer('points:paper');
  }, [version, db, ready, scope]);
  return (
    <section className="focus">
      <p className="focus-kind">
        <button className="text-action" onClick={() => openLearning('papers', 'overlay')}>
          {t('learn.papers')} <ArrowUpRight size={14} />
        </button>
      </p>
      <h2 className="focus-title">{zh ? '研究峰值对照' : 'Study peaks'}</h2>
      <Scope />
      <p className="tab-foot">
        {zh
          ? '颜色对应各篇论文。圆点表示报告的峰值，不能据此计算激活体积。'
          : 'Colours identify papers. Peaks cannot be interpreted as activation volumes.'}
      </p>
      {current.some(r => r?.missing || r?.error) ? (
        <button className="btn" onClick={retry}>
          {zh ? '无法打开全部论文，重试' : 'Some papers are unavailable. Retry'}
        </button>
      ) : !ready ? (
        <p>{t('common.loading')}</p>
      ) : (
        current.map(({paper, points}, i) => {
          const allowed = canPlace(paper, scope);
          return (
            <article className="library-row" key={ids[i]}>
              <p>
                <i className="swatch" style={{background: studyColor[i]}} />{' '}
                <b>
                  {String.fromCharCode(65 + i)} · PMID {ids[i]}
                </b>{' '}
                · {paper.year}
              </p>
              <button className="text-action" onClick={() => focusPaper(+paper.pmid)}>
                {paper.title}
              </button>
              <p className="tab-foot">{!allowed ? t('entry.unknown') : t('paper.space.' + paper.space)}</p>
              {allowed && (
                <>
                  <details>
                    <summary>
                      {zh ? '峰值坐标' : 'Peak coordinates'} ({points.length / 3}) · mm
                    </summary>
                    <div className="chips peaks-compare">
                      {Array.from({length: points.length / 3}, (_, k) => {
                        const pt = Array.from(points.slice(3 * k, 3 * k + 3));
                        return (
                          <button
                            className="chip"
                            key={k}
                            disabled={!shown}
                            aria-pressed={shown && cursor.every((v, n) => Math.abs(pt[n] - v) < 0.05)}
                            onClick={() => setCursor(pt)}
                          >
                            {formatPoint(pt)}
                          </button>
                        );
                      })}
                    </div>
                  </details>
                  {!shown && <p className="tab-foot">{t('entry.peaksHidden')}</p>}
                </>
              )}
              <ReadingButton item={'p:' + ids[i]} />
            </article>
          );
        })
      )}
    </section>
  );
}
