import {useMemo} from 'react';
import {focusRegion, focusSphere, setState, useStore} from '../app/store.js';
import {formatVolume, regionName, translate, useT} from '../app/i18n.js';
import {PIN_COLORS} from '../engine/colors.js';
import {dice, resolveRoi} from '../engine/roi.js';

export const pinTitle = (roi, lang) =>
  roi.type === 'region' ? regionName(roi.region, lang) : translate(lang, 'focus.sphere.title', {r: roi.radius});

export default function CompareView() {
  const t = useT();
  const lang = useStore(state => state.lang);
  const pins = useStore(state => state.pins);
  const tick = useStore(state => state.atlasTick);

  const rois = useMemo(
    () => pins.map(pin => resolveRoi(pin.type === 'sphere' ? pin : {type: 'region', ...pin})).filter(Boolean),
    [pins, tick],
  );
  const matrix = useMemo(() => rois.map((a, i) => rois.map((b, j) => (i === j ? null : dice(a.mask, b.mask)))), [rois]);

  return (
    <section className="focus">
      <p className="focus-kind">{t('pins.title')}</p>
      <h2 className="focus-title">{t('compare.title')}</h2>
      {rois.length < 2 ? (
        <p className="tab-lead" style={{marginTop: 10}}>{t('compare.empty')}</p>
      ) : (
        <>
          <h3 className="section-title">{t('compare.matrix')}</h3>
          <div style={{overflowX: 'auto'}}>
            <table className="matrix">
              <thead>
                <tr>
                  <th />
                  {rois.map((roi, n) => <th key={roi.key} scope="col" className="num">{n + 1}</th>)}
                </tr>
              </thead>
              <tbody>
                {rois.map((roi, i) => (
                  <tr key={roi.key}>
                    <th scope="row">
                      <button className="link-row" onClick={() => (roi.type === 'region' ? focusRegion(roi.atlas.id, roi.region.id) : focusSphere(roi.center, roi.radius))}>
                        <i className="pin-ring" style={{borderColor: `rgb(${PIN_COLORS[i % PIN_COLORS.length].join(',')})`}} />
                        <span>{i + 1}. {pinTitle(roi, lang)}</span>
                      </button>
                    </th>
                    {matrix[i].map((cell, j) => (
                      <td key={j} className="num" style={cell ? {background: `color-mix(in srgb, var(--golgi) ${Math.round(cell.dice * 70)}%, transparent)`} : undefined} title={cell ? `${t('compare.shared')} ${formatVolume(cell.both * 8, lang)}` : undefined}>
                        {cell ? cell.dice.toFixed(2) : '·'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="section-title">{t('compare.shared')}</h3>
          <table className="overlap-table">
            <tbody>
              {rois.flatMap((a, i) => rois.slice(i + 1).map((b, k) => {
                const j = i + 1 + k;
                const cell = matrix[i][j];
                return (
                  <tr key={`${a.key}|${b.key}`}>
                    <th scope="row">{i + 1} ∩ {j + 1}</th>
                    <td className="num">{formatVolume(cell.both * 8, lang)}</td>
                    <td className="num">{cell.dice.toFixed(2)}</td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </>
      )}
      {pins.length > 0 && <button className="btn" style={{marginTop: 8}} onClick={() => setState({pins: []})}>{t('compare.clear')}</button>}
    </section>
  );
}
