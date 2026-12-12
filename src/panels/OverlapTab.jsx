import {downloadCsv} from '../engine/export.js';
import {useState, useMemo} from 'react';
import {focusRegion, setHover, useStore} from '../app/store.js';
import {atlasName, regionName, useT} from '../app/i18n.js';
import {getLoadedAtlas} from '../data/registry.js';
import {maskCount} from '../engine/grid.js';
import {overlapWithAtlas} from '../engine/roi.js';

const percent = value => (value >= 0.995 ? '100' : value < 0.01 ? '<1' : String(Math.round(value * 100)));

export default function OverlapTab({roi}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const registry = useStore(state => state.registry);
  const layers = useStore(state => state.layers);
  const libraryReady = useStore(state => state.libraryReady);
  const tick = useStore(state => state.atlasTick);

  const [target, setTarget] = useState('');
  const zh = lang === 'zh';
  const filter = target === roi.atlas?.id ? '' : target;
  const groups = useMemo(() => {
    const mask = roi.mask;
    const voxels = maskCount(mask);
    const inLayers = new Set(layers.filter(layer => layer.kind === 'atlas').map(layer => layer.atlasId));
    const out = [];
    for (const meta of registry.atlases) {
      if (roi.type === 'region' && meta.id === roi.atlas.id) continue;
      if (filter && meta.id !== filter) continue;
      if (!filter && meta.family === 'schaefer' && !inLayers.has(meta.id) && meta.id !== 'schaefer400-7') continue;
      const atlas = getLoadedAtlas(meta.id);
      if (!atlas) continue;
      const all = overlapWithAtlas(mask, voxels, atlas);
      const rows = filter ? all : all.filter(row => row.ofRoi >= 0.04).slice(0, 5);
      if (rows.length) out.push({atlas, rows, covered: all.reduce((n, r) => n + r.ofRoi, 0)});
    }
    return out;
  }, [roi, registry, layers, tick, filter]);
  const exportTable = () =>
    downloadCsv(
      [
        [
          'source',
          'target_atlas',
          'target_id',
          'target_region',
          'overlap_mm3',
          'fraction_of_source',
          'fraction_of_target',
          'dice',
          'grid_mm',
          'source_alignment',
          'target_alignment',
        ],
        ...groups.flatMap(({atlas, rows}) =>
          rows.map(r => [
            roi.key,
            atlas.id,
            r.region.id,
            r.region.name,
            r.voxels * 8,
            r.ofRoi,
            r.ofRegion,
            r.dice,
            2,
            roi.atlas?.alignment || 'sphere',
            atlas.alignment,
          ]),
        ),
      ],
      'neuroatlas-crosswalk',
    );

  return (
    <div className="overlap">
      <div className="papers-tools">
        <select
          className="field"
          aria-label={zh ? '目标图谱' : 'Target atlas'}
          value={filter}
          onChange={e => setTarget(e.target.value)}
        >
          <option value="">{zh ? '全部图谱概览' : 'Atlas overview'}</option>
          {registry.atlases
            .filter(a => a.id !== roi.atlas?.id)
            .map(a => (
              <option key={a.id} value={a.id}>
                {atlasName(a, lang)}
              </option>
            ))}
        </select>
        <button className="btn" disabled={!libraryReady || !groups.length} onClick={exportTable}>
          {zh ? '导出 CSV' : 'Export CSV'}
        </button>
      </div>
      <p className="tab-lead">
        {filter
          ? zh
            ? '2 mm 网格 · 全部交叠区域，按交集由大到小排列。'
            : 'All intersections on the 2 mm grid, largest first.'
          : t('overlap.lead')}
      </p>
      {!libraryReady && <p className="muted">{t('overlap.loading')}</p>}
      {libraryReady && groups.length === 0 && (
        <p className="muted">
          {filter
            ? t('overlap.none')
            : zh
              ? '概览阈值下无匹配，请选择目标图谱查看全部交叠。'
              : 'Nothing above the overview threshold. Choose a target atlas for all intersections.'}
        </p>
      )}
      {groups.map(({atlas, rows, covered}) => (
        <table key={atlas.id} className="overlap-table" onPointerLeave={() => setHover(null)}>
          <caption>
            {atlasName(atlas, lang)}
            {roi.atlas?.vertex || atlas.vertex ? (zh ? ' · 近似投影' : ' · estimated') : ''}
            {filter && (
              <small>
                {' '}
                · {zh ? '覆盖' : 'Coverage'} {percent(covered)}%
              </small>
            )}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t('overlap.col.region')}</th>
              <th scope="col" className="num">
                {t('overlap.col.ofRoi')}
              </th>
              <th scope="col" className="num">
                {t('overlap.col.ofRegion')}
              </th>
              <th scope="col" className="num">
                {t('overlap.col.dice')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.region.id} onPointerEnter={() => setHover({atlasId: atlas.id, regionId: row.region.id})}>
                <th scope="row">
                  <button
                    className="link-row"
                    onClick={() => focusRegion(atlas.id, row.region.id, {moveCursor: false})}
                  >
                    <i className="swatch" style={{background: `rgb(${row.region.color.join(',')})`}} />
                    <span>{regionName(row.region, lang)}</span>
                  </button>
                </th>
                <td className="num">
                  <span className="bar-cell" style={{'--w': `${Math.round(row.ofRoi * 100)}%`}}>
                    {percent(row.ofRoi)}%
                  </span>
                </td>
                <td className="num">{percent(row.ofRegion)}%</td>
                <td className="num">{row.dice.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}
