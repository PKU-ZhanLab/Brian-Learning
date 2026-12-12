import {useState, useEffect, useRef} from 'react';
import {ArrowLeft, ArrowUpRight, BookOpen, LocateFixed, Search} from 'lucide-react';
import {Dialog} from './AtlasLibrary.jsx';
import {useStore, setState, setFocus, focusTerm, focusSphere, focusPaper} from '../app/store.js';
import {openLearning, locate, mobilePanel} from '../app/learning.js';
import {useT, regionName, atlasName} from '../app/i18n.js';
import {useCurated, Reference} from './NotesTab.jsx';
import {SaveItem} from './SaveItem.jsx';
import {Courses} from './Lessons.jsx';
import {getCitations} from '../engine/metaClient.js';
import {matchText} from '../engine/reading.js';
import {publications} from '../data/publications.js';
import {termLabel} from '../app/terms.js';
import {PaperDesk, Books} from './PaperDesk.jsx';
import {EntryList} from './Notebook.jsx';

const categories = {
  cortex: ['大脑皮层', 'Cortex'],
  subcortical: ['皮层下', 'Subcortex'],
  brainstem: ['脑干', 'Brainstem'],
  cerebellum: ['小脑', 'Cerebellum'],
  ventricle: ['脑室', 'Ventricles'],
  tract: ['白质束', 'White matter'],
  cranial: ['脑神经', 'Cranial nerves'],
  spinal: ['脊髓', 'Spinal cord'],
  vessel: ['血管', 'Vessels'],
};
const tabs = ['courses', 'anatomy', 'routes', 'papers', 'mine'];
export function StudyHub() {
  const t = useT(),
    lang = useStore(s => s.lang),
    zh = lang === 'zh';
  const page = useStore(s => s.studyPage) || 'courses',
    detail = useStore(s => s.detail);
  const reading = useStore(s => s.reading);
  const [attempt, retry] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.parentElement?.scrollTo(0, 0);
  }, [page, detail]);
  return (
    <Dialog title={t('learn.home')} onClose={() => setState({panel: null, detail: null})} wide>
      <div className="hub" ref={ref}>
        <div className="hub-nav" role="group" aria-label={zh ? '学习工具' : 'Study tools'}>
          {tabs.map(id => (
            <button key={id} aria-pressed={page === id} onClick={() => openLearning(id)}>
              {t('learn.' + id)}
              {id === 'papers' && reading.length ? ' · ' + reading.length : ''}
            </button>
          ))}
        </div>
        {page === 'courses' ? (
          <Courses />
        ) : (
          <HubBody key={attempt} page={page} detail={detail} lang={lang} reload={() => retry(attempt + 1)} />
        )}
      </div>
    </Dialog>
  );
}
function HubBody({page, detail, lang, reload}) {
  const {status, curated} = useCurated(),
    t = useT();
  if (status === 'loading') return <p role="status">{t('common.loading')}</p>;
  if (!curated)
    return (
      <p role="alert">
        {t('notes.failed')}{' '}
        <button className="text-action" onClick={reload}>
          {t('common.retry')}
        </button>
      </p>
    );
  if (page === 'routes') return <Routes lang={lang} />;
  if (page === 'papers') return <PaperDesk curated={curated} lang={lang} />;
  if (page === 'mine') return <MyLibrary curated={curated} lang={lang} />;
  return <Dictionary curated={curated} lang={lang} detail={detail} />;
}

function Dictionary({curated, lang, detail}) {
  const zh = lang === 'zh',
    t = useT();
  const [q, query] = useState(''),
    [category, choose] = useState('');
  const registry = useStore(s => s.registry);
  const active = Object.hasOwn(curated.structures, detail) ? curated.structures[detail] : null;
  const [limit, more] = useState(24);
  if (active) {
    const refs = curated.papersByStructure.get(detail) || [];
    return (
      <article className="dictionary-detail">
        <button className="text-action" onClick={() => openLearning('anatomy')}>
          <ArrowLeft size={15} />
          {zh ? '返回词典' : 'Back to anatomy'}
        </button>
        <header className="record-line">
          <div>
            <h3>{active.name[lang]}</h3>
            <p>{active.name[zh ? 'en' : 'zh']}</p>
          </div>
          <SaveItem item={'k:' + detail} label={active.name[lang]} />
        </header>
        {active.atlas.length ? (
          active.atlas.map(([id, n]) => (
            <button key={id} className="btn btn-primary" onClick={() => locate(id, n)}>
              <LocateFixed size={16} />
              {zh ? '在脑上定位' : 'Locate on brain'} · {registry.byId.get(id).short} #{n}
            </button>
          ))
        ) : (
          <p className="notice">
            {zh
              ? '本条目仅供阅读。当前没有可直接对应的图谱标签。'
              : 'Reading only. No directly matched label in this atlas collection.'}
          </p>
        )}
        <dl className="dictionary-notes">
          {['anatomy', 'function', 'cognition', 'clinical'].map(field => (
            <div key={field}>
              <dt>{t('notes.' + field)}</dt>
              <dd>
                {active.notes[field][lang]}
                {active.evidence
                  .filter(e => e.field === field)
                  .map((e, i) => (
                    <p className="note-evidence" key={i}>
                      {e.claim[lang]} <Reference reference={curated.references[e.ref]} />{' '}
                      <span className="note-scope">{e.scope[lang]}</span>
                    </p>
                  ))}
              </dd>
            </div>
          ))}
        </dl>
        <h4 className="section-title">{zh ? '来源与延伸阅读' : 'Sources and related reading'}</h4>
        <p className="note-scope">
          {zh
            ? '教学概述与单项研究的适用范围不同。请结合原文判断。'
            : 'Teaching summaries are broader than individual findings. Review the original evidence.'}
        </p>
        <Books
          ids={[
            ...new Set(
              [
                ...(active.references || []).map(ref => curated.papers.find(p => p.ref === ref)?.id),
                ...refs.map(r => r.paper.id),
              ].filter(Boolean),
            ),
          ]}
          curated={curated}
          lang={lang}
        />
      </article>
    );
  }
  const rows = Object.entries(curated.structures).filter(
    ([, s]) => (!category || s.category === category) && matchText(q, [s.name.zh, s.name.en, ...s.aliases]),
  );
  return (
    <>
      <div className="hub-filters">
        <label className="hub-search">
          <Search size={16} />
          <input
            type="search"
            value={q}
            onChange={e => {
              query(e.target.value);
              more(24);
            }}
            placeholder={zh ? '输入中英文名称或别名' : 'Find a name or alias'}
            aria-label={zh ? '检索解剖词典' : 'Search anatomy'}
          />
        </label>
        <select
          aria-label={zh ? '结构分类' : 'Structure group'}
          value={category}
          onChange={e => {
            choose(e.target.value);
            more(24);
          }}
        >
          <option value="">{zh ? '全部结构' : 'All structures'}</option>
          {Object.entries(categories).map(([id, label]) => (
            <option key={id} value={id}>
              {label[zh ? 0 : 1]}
            </option>
          ))}
        </select>
      </div>
      <p className="tab-foot" role="status">
        {rows.length} / {Object.keys(curated.structures).length} ·{' '}
        {zh ? '带定位标志的条目可以回到对应图谱。' : 'A locator marks entries with a matched atlas label.'}
      </p>
      <ul className="dictionary-list">
        {rows.slice(0, limit).map(([id, s]) => (
          <li key={id}>
            <button onClick={() => openLearning('anatomy', id)}>
              <span>
                <b>{s.name[lang]}</b>
                <small>{s.name[zh ? 'en' : 'zh']}</small>
              </span>
              {s.atlas.length ? <LocateFixed size={16} /> : <BookOpen size={15} />}
            </button>
          </li>
        ))}
      </ul>
      {limit < rows.length && (
        <button className="btn" onClick={() => more(limit + 24)}>
          {zh ? '更多结构' : 'Show more'}
        </button>
      )}
    </>
  );
}

function Routes({lang}) {
  const zh = lang === 'zh',
    registry = useStore(s => s.registry);
  const [id, select] = useState('jhu-tracts'),
    atlas = registry.byId.get(id);
  const tissue = [
    ['jhu-tracts', '纤维束核心', 'Tract cores'],
    ['jhu-labels', '白质分区', 'White matter'],
    ['thalamus', '丘脑投射', 'Thalamic projections'],
    ['striatum', '纹状体', 'Striatum'],
    ['yeo7', '七网络', '7 networks'],
    ['yeo17', '十七网络', '17 networks'],
  ];
  return (
    <>
      <div className="chips route-list">
        {tissue.map(([key, cn, en]) => (
          <button className="chip" key={key} aria-pressed={id === key} onClick={() => select(key)}>
            {zh ? cn : en}
          </button>
        ))}
      </div>
      <h3>{atlasName(atlas, lang)}</h3>
      <p className="tab-lead">{atlas.about[lang]}</p>
      <p className="tab-foot">
        {zh
          ? '在模板上查看群体标签。不能从这些分区推断个体连接或传递方向。'
          : 'These group labels do not establish individual connections or direction of transmission.'}
      </p>
      <ul className="dictionary-list">
        {atlas.regions.map(r => (
          <li key={r.id}>
            <button onClick={() => locate(id, r.id, {tab: 'overlap'})}>
              <i className="swatch" style={{background: 'rgb(' + r.color.join(',') + ')'}} />
              <span>{regionName(r, lang)}</span>
              <ArrowUpRight size={15} />
            </button>
          </li>
        ))}
      </ul>
      <p className="note-evidence">{atlas.cite}</p>
    </>
  );
}
function MyLibrary({curated, lang}) {
  const zh = lang === 'zh';
  const {notes, evidence, bookmarks, registry, projectName} = useStore(s => s);
  const [q, query] = useState('');
  const keys = [...new Set([...bookmarks, ...Object.keys(notes), ...evidence.map(e => e.key)])];
  const papers = keys
    .filter(key => /^p:[1-9]\d{0,9}$/.test(key))
    .map(k => k.slice(2))
    .join(',');
  const [titles, remember] = useState({});
  useEffect(() => {
    if (!papers) return;
    let alive = true;
    getCitations(papers.split(',')).then(
      items => {
        if (alive) remember(Object.fromEntries(items.map(r => [r.pmid, r])));
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [papers]);
  const read = keys
    .map(key => {
      const [kind, a, n] = key.split(':'),
        id = key.slice(2);
      const record = publications.find(v => v.id === id);
      const region = kind === 'r' ? registry.byId.get(a)?.byId.get(+n) : null;
      const ref = curated.references[curated.papers.find(p => p.id === id)?.ref];
      const entries = evidence.filter(e => e.key === key);
      const title =
        (kind === 'k'
          ? curated.structures[id]?.name?.[lang]
          : kind === 'p'
            ? titles[a]
              ? titles[a].title + ' · PMID ' + a
              : 'PMID ' + a
            : kind === 'e'
              ? record?.label[zh ? 0 : 1]
              : region
                ? regionName(region, lang)
                : kind === 't'
                  ? termLabel(id, lang)
                  : kind === 'c'
                    ? ref?.title
                    : kind === 's'
                      ? (zh ? '球形区域 ' : 'Sphere ') + a + ' · ' + n + ' mm'
                      : '') || key;
      const show = () => {
        if (kind === 'k') return openLearning('anatomy', id);
        if (kind === 'c') return openLearning('papers', key);
        if (region) return locate(a, +n);
        if (kind === 'p' && /^\d+$/.test(id)) focusPaper(+a);
        else if (kind === 'e' && record) setFocus({type: 'sources', id});
        else if (kind === 't' && id) focusTerm(id);
        else if (
          kind === 's' &&
          a.split(',').length === 3 &&
          a.split(',').every(x => Number.isFinite(+x) && Math.abs(+x) <= 130) &&
          +n >= 2 &&
          +n <= 40
        )
          focusSphere(a.split(',').map(Number), +n);
        else return;
        setState({panel: null, sheet: mobilePanel()});
      };
      const saved = bookmarks.includes(key);
      return {
        key,
        title,
        show,
        saved,
        entries,
        search:
          kind === 'p'
            ? [titles[a]?.doi, titles[a]?.authors, titles[a]?.year]
            : region
              ? [region.name, region.zh]
              : kind === 'k'
                ? Object.values(curated.structures[id]?.name || {})
                : [],
      };
    })
    .filter(r =>
      matchText(q, [
        r.key,
        r.title,
        ...r.search,
        notes[r.key],
        ...r.entries.flatMap(x => [x.title, x.source, x.finding, x.method, x.location]),
      ]),
    );
  return (
    <>
      <div className="hub-filters">
        <label className="hub-search">
          <Search size={16} />
          <input
            type="search"
            aria-label={zh ? '检索我的资料' : 'Search my library'}
            placeholder={zh ? '搜收藏、笔记或证据' : 'Find bookmarks, notes and records'}
            value={q}
            onChange={e => query(e.target.value)}
          />
        </label>
        <button className="btn" onClick={() => setState({panel: 'project'})}>
          {zh ? '保存项目' : 'Save project'}
        </button>
      </div>
      <p className="tab-foot">
        {projectName} · {read.length} / {keys.length} ·{' '}
        {zh ? '收藏和笔记随项目保存。' : 'Bookmarks and notes travel with the project.'}
      </p>
      {!keys.length && (
        <p className="tab-lead">
          {zh
            ? '在脑区、论文或词典条目旁点击书签。写过的笔记和证据也会出现在这里。'
            : 'Bookmark a region, paper or anatomy entry. Notes and evidence records also appear here.'}
        </p>
      )}
      {!!keys.length && !read.length && (
        <p className="shelf-hint">
          {zh ? '无匹配项。试试一个关键词或清空搜索。' : 'No matches. Try a keyword or clear the search.'}
        </p>
      )}
      {read.map(({key, title, show, saved, entries}) => (
        <article className="library-row" key={key}>
          <div className="record-line">
            <button className="text-action" onClick={show}>
              {title}
            </button>
            {saved && <SaveItem item={key} label={title} />}
          </div>
          {notes[key] && <p style={{whiteSpace: 'pre-wrap'}}>{notes[key]}</p>}
          {entries.length > 0 && <EntryList itemKey={key} />}
        </article>
      ))}
    </>
  );
}
