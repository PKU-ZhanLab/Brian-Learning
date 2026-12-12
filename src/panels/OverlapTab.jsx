import {useMemo} from 'react';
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

  const groups = useMemo(() => {
    const mask = roi.mask;
    const voxels = maskCount(mask);
    const inLayers = new Set(layers.filter(layer => layer.kind === 'atlas').map(layer => layer.atlasId));
    const out = [];
    for (const meta of registry.atlases) {
      if (roi.type === 'region' && meta.id === roi.atlas.id) continue;
      if (meta.family === 'schaefer' && !inLayers.has(meta.id) && meta.id !== 'schaefer400-7') continue;
      const atlas = getLoadedAtlas(meta.id);
      if (!atlas) continue;
      const rows = overlapWithAtlas(mask, voxels, atlas).filter(row => row.ofRoi >= 0.04).slice(0, 5);
      if (rows.length) out.push({atlas, rows});
    }
    return out;
  }, [roi, registry, layers, tick]);

  return (
    <div className="overlap">
      <p className="tab-lead">{t('overlap.lead')}</p>
      {!libraryReady && <p className="muted">{t('overlap.loading')}</p>}
      {libraryReady && groups.length === 0 && <p className="muted">{t('overlap.none')}</p>}
      {groups.map(({atlas, rows}) => (
        <table key={atlas.id} className="overlap-table" onPointerLeave={() => setHover(null)}>
          <caption>{atlasName(atlas, lang)}</caption>
          <thead>
            <tr>
              <th scope="col">{t('overlap.col.region')}</th>
              <th scope="col" className="num">{t('overlap.col.ofRoi')}</th>
              <th scope="col" className="num">{t('overlap.col.ofRegion')}</th>
              <th scope="col" className="num">{t('overlap.col.dice')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.region.id} onPointerEnter={() => setHover({atlasId: atlas.id, regionId: row.region.id})}>
                <th scope="row">
                  <button className="link-row" onClick={() => focusRegion(atlas.id, row.region.id, {moveCursor: false})}>
                    <i className="swatch" style={{background: `rgb(${row.region.color.join(',')})`}} />
                    <span>{regionName(row.region, lang)}</span>
                  </button>
                </th>
                <td className="num">
                  <span className="bar-cell" style={{'--w': `${Math.round(row.ofRoi * 100)}%`}}>{percent(row.ofRoi)}%</span>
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
