import {useEffect, useMemo, useRef, useState} from 'react';
import {focusRegion, setActiveAtlas, setHover, useStore} from '../app/store.js';
import {atlasName, regionName, translate, useT} from '../app/i18n.js';
import {NETWORK_NAMES} from '../app/names.js';
import {conceptRows, filterRows, matchConcepts, labelSide} from '../engine/concepts.js';
import {openConcept, selectConceptRegion} from '../app/conceptNavigation.js';

export default function RegionList() {
  const t = useT();
  const lang = useStore(state => state.lang);
  const registry = useStore(state => state.registry);
  const activeAtlas = useStore(state => state.activeAtlas);
  const layers = useStore(state => state.layers);
  const focus = useStore(state => state.focus);
  const hover = useStore(state => state.hover);
  const [query, setQuery] = useState('');
  const listRef = useRef(null);
  const atlas = registry.byId.get(activeAtlas);

  useEffect(() => setQuery(''), [activeAtlas]);

  const {matches: concepts, exact: matched, hemi} = useMemo(() => matchConcepts(query), [query]);
  const exact = matched && !atlas?.custom;
  const concept = exact && concepts.length === 1 ? concepts[0] : null;
  const linked = useMemo(() => {
    if (!exact) return null;
    const rows = concept ? filterRows(conceptRows(registry, concept), activeAtlas, hemi) : [];
    return new Map(rows.map(row => [row.region.id, row.relation]));
  }, [concept, exact, registry, activeAtlas, hemi]);

  const groups = useMemo(() => {
    if (!atlas) return [];
    const needle = query.trim().toLowerCase();
    const matches = region =>
      linked
        ? linked.has(region.id)
        : !needle ||
          region.name.toLowerCase().includes(needle) ||
          (region.zh || '').includes(needle) ||
          (region.abbr || '').toLowerCase().includes(needle) ||
          (region.src || '').toLowerCase().includes(needle) ||
          String(region.id) === needle;
    const byNetwork = atlas.family === 'schaefer';
    const order = [];
    const map = new Map();
    for (const region of atlas.regions) {
      if (!matches(region)) continue;
      const key = byNetwork ? region.grp : atlas.custom ? region.hemi : labelSide(region);
      if (!map.has(key)) {
        map.set(key, []);
        order.push(key);
      }
      map.get(key).push(region);
    }
    if (!byNetwork) order.sort((a, b) => 'LRB'.indexOf(a) - 'LRB'.indexOf(b));
    return order.map(key => ({
      key,
      title: byNetwork
        ? (NETWORK_NAMES[key] || [key, key])[lang === 'zh' ? 0 : 1]
        : translate(lang, key === 'L' ? 'regions.left' : key === 'R' ? 'regions.right' : 'regions.mid'),
      regions: map.get(key),
    }));
  }, [atlas, query, lang, linked]);

  const selectedId = focus?.type === 'region' && focus.atlasId === activeAtlas ? focus.regionId : 0;
  useEffect(() => {
    if (!selectedId) return;
    // Scroll the list itself: scrollIntoView would also move the page when the list is in a closed sheet.
    const list = listRef.current;
    const row = list?.querySelector('[aria-current="true"]');
    if (!row) return;
    const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    if (top < list.scrollTop + 30 || top + row.offsetHeight > list.scrollTop + list.clientHeight - 14) {
      list.scrollTop = Math.max(0, top - Math.floor(list.clientHeight * 0.42));
    }
  }, [selectedId, activeAtlas]);

  if (!atlas) return null;
  const atlasLayers = layers.filter(layer => layer.kind === 'atlas');
  const hoverId = hover?.atlasId === activeAtlas ? hover.regionId : 0;

  return (
    <section className="regions">
      <header className="regions-head">
        {atlasLayers.length > 1 ? (
          <select
            className="field regions-atlas"
            value={activeAtlas}
            onChange={event => setActiveAtlas(event.target.value)}
            aria-label={t('layers.use')}
          >
            {[...atlasLayers].reverse().map(layer => (
              <option key={layer.id} value={layer.atlasId}>
                {atlasName(registry.byId.get(layer.atlasId), lang)}
              </option>
            ))}
            {!atlasLayers.some(layer => layer.atlasId === activeAtlas) && (
              <option value={activeAtlas}>{atlasName(atlas, lang)}</option>
            )}
          </select>
        ) : (
          <h2>{atlasName(atlas, lang)}</h2>
        )}
        <input
          className="field"
          type="search"
          value={query}
          placeholder={t('regions.filter', {n: atlas.regions.length})}
          aria-label={t('regions.filter', {n: atlas.regions.length})}
          onChange={event => setQuery(event.target.value)}
        />
        {exact && (
          <div className="regions-concept">
            {concepts.map(c => (
              <button key={c.code} onClick={() => openConcept(c.code, hemi)}>
                {c[lang]} · {lang === 'zh' ? '跨图谱查看' : 'All atlases'} →
              </button>
            ))}
            {linked.size > 0 && [...linked.values()].some(v => v === 'near' || v === 'joint') && (
              <small>
                {lang === 'zh' ? '含定位参照，范围以图谱标签为准。' : 'Includes landmarks. Check atlas boundaries.'}
              </small>
            )}
          </div>
        )}
      </header>
      <div className="regions-scroll" ref={listRef} onPointerLeave={() => setHover(null)}>
        {groups.length === 0 && (!exact || concept) && (
          <p className="regions-none">
            {exact
              ? lang === 'zh'
                ? '此图谱下没有对应分区。'
                : 'No matching parcels in this atlas.'
              : t('regions.none')}
          </p>
        )}
        {groups.map(group => (
          <div key={group.key} className="regions-group">
            <h3>
              {group.title}
              <span className="num">{group.regions.length}</span>
            </h3>
            <ul>
              {group.regions.map(region => (
                <li key={region.id}>
                  <button
                    className={`region-row${hoverId === region.id ? ' is-hover' : ''}`}
                    aria-current={selectedId === region.id ? 'true' : undefined}
                    onClick={() =>
                      concept
                        ? selectConceptRegion(atlas.id, region.id, {code: concept.code, hemi, atlasId: atlas.id})
                        : focusRegion(atlas.id, region.id)
                    }
                    onPointerEnter={() => setHover({atlasId: atlas.id, regionId: region.id})}
                    onFocus={() => setHover({atlasId: atlas.id, regionId: region.id})}
                    title={lang === 'zh' && region.zh ? region.name : undefined}
                  >
                    <i className="swatch" style={{background: `rgb(${region.color.join(',')})`}} />
                    <span>{regionName(region, lang)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
