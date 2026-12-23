import {useMemo, useRef, useState} from 'react';
import {ArrowLeft, ArrowUpRight, ChevronRight, Link2} from 'lucide-react';
import {Dialog} from './AtlasLibrary.jsx';
import {setFocus, setState, useStore} from '../app/store.js';
import {atlasName, regionName} from '../app/i18n.js';
import {copyConcept, selectConceptRegion} from '../app/conceptNavigation.js';
import {byCode, conceptRows, filterRows} from '../engine/concepts.js';
import {findRecords} from '../data/publications.js';

const guidance = {
  PFC: [
    '前额叶包括多个区域，研究使用的边界各有不同。先按论文里的亚区和图谱缩小范围，再选一个分区。',
    'The prefrontal cortex spans multiple areas. Check which subdivision and atlas the paper used before choosing a parcel.',
  ],
  dlPFC: [
    '背外侧前额叶跨越多个分区。9-46d 和 46 是两个不同的标签，请按论文的定义选择。',
    'The dorsolateral prefrontal cortex spans several parcels. Areas 9-46d and 46 are separate labels. Check the definition in your paper.',
  ],
  broad: [
    '不同图谱对这一带的划分有差异。下列标签供定位，单个标签或它们的并集都不能代表整个概念。',
    'Boundaries vary by definition. Use the parcels below as landmarks. Neither a single parcel nor their union defines the full region.',
  ],
  area: [
    '同一脑区在不同图谱中的边界可能不同。选择一个标签查看该图谱的分区。',
    'Boundaries can vary across atlases. Select a label to inspect its parcel in that atlas.',
  ],
  functional: [
    '这是功能定位区。下方的解剖参照仅用于找位置。提取 ROI 时，请核对原研究的定位任务、坐标或掩膜。',
    'This area is defined by a functional localizer. Use these landmarks for orientation. Check the study’s task, coordinates or mask for the actual ROI.',
  ],
  network: [
    'Yeo 显示双侧网络，Schaefer 列出归入这个网络的单个分区。按左右侧筛选可查看单侧分区。',
    'Yeo shows bilateral networks. Schaefer lists individual parcels assigned to a network. Filter by side to see those parcels.',
  ],
  SalVentAttn: [
    '这里的 Yeo 和 Schaefer 标签把显著性和腹侧注意合在一起，不能据此单独提取其中一个网络。',
    'These Yeo and Schaefer labels group salience and ventral attention together. They cannot isolate either network.',
  ],
};
const relations = {
  named: ['图谱分区', 'Atlas labels'],
  near: ['定位参照', 'Landmarks'],
  network: ['网络归属', 'Network labels'],
  joint: ['合并标签', 'Combined labels'],
};

const pageSize = 40;
export default function ConceptBrowser() {
  const registry = useStore(s => s.registry);
  const lang = useStore(s => s.lang);
  const start = useStore(s => s.concept);
  const [selection, change] = useState(start);
  const [trail, setTrail] = useState([]);
  const [limit, setLimit] = useState(pageSize);
  const container = useRef(null);
  const {code, hemi, atlasId} = selection;
  const concept = byCode.get(code);
  const zh = lang === 'zh';
  const ix = zh ? 0 : 1;
  const rows = useMemo(() => conceptRows(registry, concept), [registry, concept]);
  const available = useMemo(() => [...new Set(rows.map(row => row.atlas))], [rows]);
  const visible = filterRows(rows, atlasId, hemi);
  const groups = new Map();
  for (const row of visible.slice(0, limit)) {
    const key = row.atlas.id + '-' + row.relation;
    if (!groups.has(key)) groups.set(key, {atlas: row.atlas, relation: row.relation, regions: []});
    groups.get(key).regions.push(row.region);
  }
  const update = next => {
    change(next);
    setLimit(pageSize);
    container.current.closest('.dialog-body').scrollTop = 0;
  };
  const explore = next => {
    const options = conceptRows(registry, byCode.get(next));
    setTrail(t => [...t.slice(-9), selection]);
    update({code: next, hemi, atlasId: filterRows(options, atlasId, hemi).length ? atlasId : ''});
  };
  const sources = ['FFA', 'IFG', 'pre-SMA'].includes(code)
    ? findRecords(code).filter(
        r => !hemi || r.reported.some(([name]) => name.startsWith(hemi === 'L' ? 'Left' : 'Right')),
      )
    : [];
  return (
    <Dialog title={code + ' · ' + concept[lang]} onClose={() => setState({panel: null})}>
      <div className="concept" ref={container}>
        <div className="concept-meta">
          {trail.length > 0 ? (
            <button
              className="concept-back"
              onClick={() => {
                update(trail.at(-1));
                setTrail(t => t.slice(0, -1));
              }}
            >
              <ArrowLeft size={14} />
              {trail.at(-1).code}
            </button>
          ) : (
            <span lang={zh ? 'en' : 'zh'}>{zh ? concept.en : concept.zh}</span>
          )}
          <button className="concept-copy" onClick={() => copyConcept(selection)}>
            <Link2 size={15} />
            {zh ? '复制词条链接' : 'Copy link'}
          </button>
        </div>
        <p className="concept-guide">
          {(guidance[code] || guidance[concept.system] || guidance[concept.kind])[ix]}{' '}
          {concept.source && (
            <a href={concept.source[1]} target="_blank" rel="noreferrer">
              {concept.source[0]} <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          )}
        </p>
        {concept.related && (
          <div className={'concept-related' + (code === 'PFC' ? ' is-pfc' : '')}>
            {concept.related.split(' ').map(next => (
              <button key={next} aria-label={next} title={byCode.get(next)[lang]} onClick={() => explore(next)}>
                {next}
                {code === 'PFC' && (
                  <small>{byCode.get(next)[lang].replace(/前额叶皮层$| (?:prefrontal )?cortex$/, '')}</small>
                )}
              </button>
            ))}
          </div>
        )}
        {sources.length > 0 && (
          <div className="concept-sources">
            {sources.map(record => (
              <button
                key={record.id}
                onClick={() => {
                  setFocus({type: 'sources', id: record.id});
                  setState({panel: null, sheet: matchMedia('(max-width:940px)').matches ? 'inspect' : null});
                }}
              >
                {zh ? '论文原表' : 'Original tables'} · {record.label[ix]} <ChevronRight size={14} />
              </button>
            ))}
          </div>
        )}
        <div className="concept-filters">
          <select
            className="field"
            aria-label={zh ? '筛选图谱' : 'Filter by atlas'}
            value={atlasId}
            onChange={e => update({...selection, atlasId: e.target.value})}
          >
            <option value="">
              {zh ? '全部图谱' : 'All atlases'} ({available.length})
            </option>
            {available.map(a => (
              <option key={a.id} value={a.id} disabled={!filterRows(rows, a.id, hemi).length}>
                {a.short}
              </option>
            ))}
          </select>
          <div role="group" aria-label={zh ? '侧别' : 'Hemisphere'}>
            {['', 'L', 'R'].map((side, i) => (
              <button
                key={side}
                aria-pressed={side === hemi}
                disabled={!filterRows(rows, atlasId, side).length}
                onClick={() => update({...selection, hemi: side})}
              >
                {(zh ? ['全部', '左侧', '右侧'] : ['All', 'Left', 'Right'])[i]}
              </button>
            ))}
          </div>
          <span role="status" className="num">
            {visible.length} {zh ? '个标签' : visible.length === 1 ? 'label' : 'labels'}
          </span>
        </div>
        {[...groups].map(([key, {atlas, relation, regions}]) => (
          <section key={key} className="concept-atlas">
            <h3>
              <a href={'https://doi.org/' + atlas.doi} title={atlas.cite} target="_blank" rel="noreferrer">
                {atlas.short} <ArrowUpRight size={13} aria-hidden="true" />
              </a>
              <span>{relations[relation][ix]}</span>
            </h3>
            <ul>
              {regions.map(region => (
                <li key={region.id}>
                  <button
                    title={atlasName(atlas, lang) + ' · ' + region.name}
                    onClick={() => selectConceptRegion(atlas.id, region.id, selection)}
                  >
                    <i className="swatch" style={{background: 'rgb(' + region.color.join(',') + ')'}} />
                    <span>{regionName(region, lang)}</span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {visible.length > limit && (
          <button className="btn concept-more" onClick={() => setLimit(limit + pageSize)}>
            {zh ? '继续显示' : 'Show more'} ({visible.length - limit})
          </button>
        )}
      </div>
    </Dialog>
  );
}
