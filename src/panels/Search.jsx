import {useEffect, useMemo, useRef, useState} from 'react';
import {Search as SearchIcon} from 'lucide-react';
import {loadCurated} from '../data/curated.js';
import {openLearning} from '../app/learning.js';
import {matchText, findGuides, matchesReading, cleanQuery} from '../engine/reading.js';
import {findRecords} from '../data/publications.js';
import {
  addAtlasLayer,
  setFocus,
  setState,
  getState,
  focusPaper,
  focusRegion,
  focusTerm,
  setCursor,
  useStore,
} from '../app/store.js';
import {useDebounced, useMediaQuery} from '../app/hooks.js';
import {atlasName, formatCount, formatPoint, regionAltName, regionName, useT} from '../app/i18n.js';
import {searchLiterature} from '../engine/metaClient.js';
import TERM_ZH from '../app/terms.zh.json';
import {termLabel} from '../app/terms.js';
import {coordinateInput} from '../engine/searchInput.js';
import {matchConcepts, conceptRows, filterRows} from '../engine/concepts.js';
import {openConcept, selectConceptRegion} from '../app/conceptNavigation.js';

function searchRegions(registry, layers, query, limit = 9) {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2 && !/[一-鿿]/.test(needle)) return [];
  const listed = new Set(
    layers.filter(layer => layer.kind === 'atlas' && layer.visible && layer.opacity > 0).map(layer => layer.atlasId),
  );
  const hits = [];
  const wordStart = new RegExp('(^|[\\s_(])' + needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  for (const atlas of registry.atlases) {
    const bonus = listed.has(atlas.id) ? 30 : atlas.family === 'schaefer' ? -15 : 0;
    for (const region of atlas.regions) {
      const name = region.name.toLowerCase();
      const zh = region.zh || '';
      const abbr = (region.abbr || '').toLowerCase();
      let score = 0;
      if (region.src?.toLowerCase() === needle) score = 99;
      else if (abbr && abbr === needle) score = 95;
      else if (name === needle || zh === needle) score = 100;
      else if (name.startsWith(needle) || zh.startsWith(needle)) score = 80;
      else if (wordStart.test(name)) score = 70;
      else if (name.includes(needle) || zh.includes(needle)) score = 50;
      else if ((region.src || '').toLowerCase().includes(needle)) score = 40;
      if (score) hits.push({atlas, region, score: score + bonus - Math.min(name.length, 60) / 20});
    }
  }
  hits.sort((a, b) => b.score - a.score);
  const perAtlas = new Map();
  const out = [];
  for (const hit of hits) {
    const used = perAtlas.get(hit.atlas.id) || 0;
    if (used >= 3) continue;
    perAtlas.set(hit.atlas.id, used + 1);
    out.push(hit);
    if (out.length >= limit) break;
  }
  return out;
}

export default function Search() {
  const t = useT();
  const scope = useStore(s => s.scope);
  const lang = useStore(state => state.lang);
  const registry = useStore(state => state.registry);
  const layers = useStore(state => state.layers);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState(null);
  const [recent, setRecent] = useState([]);
  const text = cleanQuery(query);
  const {point, issue} = useMemo(() => coordinateInput(text), [text]);
  const [attempt, setAttempt] = useState(0);
  const [literature, setLiterature] = useState({query: '', terms: [], papers: [], pending: false});
  const narrow = useMediaQuery('(max-width:640px)');
  const tiny = useMediaQuery('(max-width:435px)');
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const debounced = useDebounced(point || issue ? '' : text, 180);
  const [books, saveBooks] = useState(null);
  useEffect(() => {
    if (!books && text && !point && !issue) loadCurated().then(saveBooks, () => {});
  }, [text, books, point, issue]);

  useEffect(() => {
    const onKey = event => {
      if (getState().panel) return;
      if (
        (event.key === 'k' && (event.metaKey || event.ctrlKey)) ||
        (event.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || ''))
      ) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const text = debounced;
    if (text.length < 2) {
      setLiterature({query: text, terms: [], papers: [], pending: false});
      return undefined;
    }
    let alive = true;
    setLiterature(previous => ({...previous, pending: true}));
    searchLiterature(text)
      .then(result => alive && setLiterature({query: text, ...result, pending: false}))
      .catch(() => alive && setLiterature({query: text, terms: [], papers: [], pending: false, failed: true}));
    return () => {
      alive = false;
    };
  }, [debounced, scope, attempt]);

  const results = useMemo(() => {
    if (!text || issue) return [];
    const out = [];
    if (point) {
      out.push({
        kind: 'point',
        key: 'point',
        group: '',
        title: formatPoint(point),
        note: t('search.goto'),
        run: () => setCursor(point, {focus: true, push: true}),
      });
      return out;
    }
    const {matches, exact, hemi} = matchConcepts(text);
    const conceptOptions = matches.map(concept => ({
      kind: 'concept',
      key: 'concept-' + concept.code,
      group: t('search.concepts'),
      title: concept.code + ' · ' + concept[lang],
      alt: lang === 'zh' ? concept.en : '',
      note: hemi ? t(hemi === 'L' ? 'regions.left' : 'regions.right') : lang === 'zh' ? '看分区' : 'Browse',
      recent: {code: concept.code, hemi},
      run: () => openConcept(concept.code, hemi),
    }));
    // Keep full-name anatomical lookups one click away. An acronym or a
    // broad/functional concept always asks the reader to choose a definition.
    const direct =
      exact &&
      matches.length === 1 &&
      matches[0].kind === 'area' &&
      [matches[0].en.toLowerCase(), matches[0].zh].includes(text.toLowerCase());
    if (!direct && exact) out.push(...conceptOptions);
    const hits = !exact
      ? searchRegions(registry, layers, text)
      : matches.length === 1
        ? filterRows(conceptRows(registry, matches[0]), '', hemi)
            .filter(row => row.relation === 'named')
            .slice(0, 6)
        : [];
    // Preserve local label lookups even if an imported atlas uses an
    // abbreviation verbatim. Local labels never enter the public glossary.
    if (exact) {
      const local = registry.atlases.filter(atlas => atlas.custom);
      if (local.length) hits.unshift(...searchRegions({atlases: local}, layers, text));
    }
    for (const hit of hits) {
      out.push({
        kind: 'region',
        key: `r${hit.atlas.id}:${hit.region.id}`,
        group: t('search.regions'),
        swatch: hit.region.color,
        title: regionName(hit.region, lang),
        alt: regionAltName(hit.region, lang),
        note: hit.atlas.short,
        run: () =>
          exact && !hit.atlas.custom
            ? selectConceptRegion(hit.atlas.id, hit.region.id, {code: matches[0].code, hemi, atlasId: ''})
            : focusRegion(hit.atlas.id, hit.region.id),
      });
    }
    if (direct || !exact) out.push(...conceptOptions);
    const seenTerms = new Set();
    for (const term of literature.query === text ? literature.terms : []) {
      seenTerms.add(term.term);
      out.push({
        kind: 'term',
        key: `t${term.term}`,
        group: t('search.terms'),
        title: termLabel(term.term, lang),
        note: t('search.studies', {n: formatCount(term.n, lang)}),
        run: () => focusTerm(term.term),
      });
    }
    if (/[\u4e00-\u9fff]/.test(text)) {
      // The vocabulary is English; Chinese queries go through the glossary.
      const glossed = Object.entries(TERM_ZH).filter(([term, zh]) => zh.includes(text) && !seenTerms.has(term));
      glossed.sort((a, b) => a[1].length - b[1].length || a[0].length - b[0].length);
      for (const [term] of glossed.slice(0, 6)) {
        out.push({
          kind: 'term',
          key: `t${term}`,
          group: t('search.terms'),
          title: termLabel(term, lang),
          note: '',
          run: () => focusTerm(term),
        });
      }
    }
    const needle = text.toLowerCase();
    for (const atlas of registry.atlases) {
      if (
        atlasName(atlas, 'en').toLowerCase().includes(needle) ||
        atlasName(atlas, 'zh').includes(text) ||
        atlas.short.toLowerCase().includes(needle) ||
        (atlas.id === 'hcp' && ['glasser', 'hcp', 'mmp', 'hcp-mmp', 'hcp-mmp1.0'].includes(needle)) ||
        (atlas.id === 'dkt' && ['aparc.dktatlas', 'dktatlas40', 'dktatlas40.annot'].includes(needle)) ||
        (atlas.id === 'destrieux' && ['a2009s', 'aparc.a2009s.annot'].includes(needle)) ||
        (atlas.id === 'dk' && ['freesurfer', 'aparc', 'aparc.annot', 'desikan killiany'].includes(needle))
      ) {
        out.push({
          kind: 'atlas',
          key: `a${atlas.id}`,
          group: t('search.atlases'),
          title: atlasName(atlas, lang),
          note: t('search.add'),
          run: () => addAtlasLayer(atlas.id),
        });
      }
    }
    for (const record of findRecords(needle)) {
      out.push({
        kind: 'sources',
        key: record.id,
        group: t('entry.titleResults'),
        title: record.label[lang === 'zh' ? 0 : 1],
        note: record.method + ' · ' + record.title,
        run: () => setFocus({type: 'sources', id: record.id}),
      });
    }
    if (books) {
      const guides = findGuides(books, text),
        explicit = /综述|导读|专题|review|reading/i.test(text);
      for (const g of guides.slice(0, explicit ? 6 : 2))
        out.push({
          kind: 'book',
          key: 'g' + g.id,
          group: lang === 'zh' ? '阅读专题' : 'Reading guides',
          title: g.question[lang],
          note: g.name[lang],
          run: () => openLearning('papers', 'guide:' + g.id),
        });
      const exact = cleanQuery(text).toLowerCase();
      const matches = books.papers
        .filter(p => matchesReading(books, p, text))
        .sort((a, b) => {
          const rank = p => {
            const r = books.references[p.ref];
            return Number([r.doi?.toLowerCase(), String(r.pmid), r.title.toLowerCase()].includes(exact));
          };
          return rank(b) - rank(a) || (books.references[b.ref].cited ?? -1) - (books.references[a.ref].cited ?? -1);
        });
      for (const p of matches.slice(0, 4)) {
        const r = books.references[p.ref];
        out.push({
          kind: 'book',
          key: 'c' + p.id,
          group: lang === 'zh' ? '整理文献' : 'Curated reading',
          title: r.title,
          note: r.authors.split(',')[0] + ' · ' + r.year,
          run: () => openLearning('papers', 'c:' + p.id),
        });
      }
    }
    for (const paper of literature.query === text ? literature.papers : []) {
      out.push({
        kind: 'paper',
        key: `p${paper.pmid}`,
        group: t('search.papers'),
        title: paper.title,
        note: `${paper.authors.split(',')[0]}${paper.authors.includes(',') ? ' et al.' : ''} ${paper.year || ''}`,
        run: () => focusPaper(paper.pmid),
      });
    }
    if (books) {
      for (const [id, s] of Object.entries(books.structures)
        .filter(([, s]) => matchText(text, [s.name.en, s.name.zh, ...s.aliases]))
        .slice(0, 5)) {
        out.push({
          kind: 'book',
          key: 'k' + id,
          group: t('learn.anatomy'),
          title: s.name[lang],
          note: t('learn.anatomy'),
          run: () => openLearning('anatomy', id),
        });
      }
    }
    return out;
  }, [text, point, issue, registry, layers, lang, literature, t, books]);

  // Late literature matches can insert rows above a keyboard selection.
  const active = Math.max(
    0,
    results.findIndex(item => item.key === activeKey),
  );
  const pending = !point && !issue && text.length >= 2 && (literature.query !== text || literature.pending);
  const failed = !pending && !issue && literature.query === text && literature.failed;

  const run = item => {
    if (item.recent)
      setRecent(previous => [item.recent, ...previous.filter(entry => entry.code !== item.recent.code)].slice(0, 3));
    item.run();
    if (!['book', 'concept'].includes(item.kind) && matchMedia('(max-width:940px)').matches)
      setState({sheet: item.kind === 'atlas' ? 'layers' : 'inspect'});
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };

  const onKeyDown = event => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveKey(results[Math.min(results.length - 1, active + 1)]?.key);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveKey(results[Math.max(0, active - 1)]?.key);
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault();
      run(results[active]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setQuery('');
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  useEffect(() => {
    const box = boxRef.current;
    const option = box?.querySelector('[aria-selected="true"]');
    if (!option) return;
    const top = option.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + option.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = top + option.offsetHeight - box.clientHeight;
  }, [active]);

  const showList = open && query.trim().length > 0;
  let lastGroup = null;
  return (
    <div className="search" onBlur={event => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <SearchIcon size={15} strokeWidth={1.8} aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={showList ? 'search-results' : undefined}
        aria-activedescendant={showList && results[active] ? 'search-option-' + active : undefined}
        aria-autocomplete="list"
        value={query}
        placeholder={t(tiny ? 'search.tiny' : narrow ? 'search.short' : 'search.placeholder')}
        aria-label={t('search.placeholder')}
        onChange={event => {
          setActiveKey(null);
          setQuery(event.target.value);
          setOpen(document.activeElement === inputRef.current);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <kbd aria-hidden="true">/</kbd>
      {open && !query.trim() && (
        <div className="search-hint">
          {recent.length > 0 && (
            <div>
              <span>{lang === 'zh' ? '刚看过' : 'Recent'}</span>
              {recent.map(entry => (
                <button
                  key={entry.code}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => run({kind: 'concept', recent: entry, run: () => openConcept(entry.code, entry.hemi)})}
                >
                  {entry.hemi && entry.hemi + ' · '}
                  {entry.code}
                </button>
              ))}
              <button
                className="clear-recent"
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  inputRef.current?.focus();
                  setRecent([]);
                }}
              >
                {lang === 'zh' ? '清除' : 'Clear'}
              </button>
            </div>
          )}
          <div>
            <span>{t('search.hint')}</span>
            {['PFC', 'FFA', 'DMN', '−24 −4 −20'].map(example => (
              <button
                key={example}
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  inputRef.current?.focus();
                  setActiveKey(null);
                  setQuery(example);
                }}
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}
      {showList && (
        <ul className="search-list" id="search-results" role="listbox" ref={boxRef}>
          {failed && (
            <li className="search-none">
              {t('toast.lit-failed')}{' '}
              <button
                className="text-action"
                onMouseDown={e => e.preventDefault()}
                onClick={() => setAttempt(n => n + 1)}
              >
                {t('common.retry')}
              </button>
            </li>
          )}
          {results.length === 0 && !pending && !failed && (
            <li className="search-none">{t(issue ? 'search.' + issue : 'search.none')}</li>
          )}
          {results.map((item, index) => {
            const header = item.group && item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <li key={item.key} role="presentation">
                {header && <h3>{header}</h3>}
                <button
                  role="option"
                  id={'search-option-' + index}
                  tabIndex={-1}
                  onMouseDown={e => e.preventDefault()}
                  aria-selected={index === active}
                  className={`search-item kind-${item.kind}`}
                  onPointerMove={() => setActiveKey(item.key)}
                  onClick={() => run(item)}
                >
                  {item.swatch && <i className="swatch" style={{background: `rgb(${item.swatch.join(',')})`}} />}
                  <span className="search-title">
                    {item.title}
                    {item.alt && <em>{item.alt}</em>}
                  </span>
                  <span className="search-note">{item.note}</span>
                </button>
              </li>
            );
          })}
          {pending && <li className="search-none">{t('search.loadingPapers')}</li>}
        </ul>
      )}
    </div>
  );
}
