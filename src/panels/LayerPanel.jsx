import {useState} from 'react';
import {importImage} from '../app/importImage.js';
import {ChevronDown, ChevronUp, Eye, EyeOff, Plus, X} from 'lucide-react';
import {
  focusRegion,
  focusSphere,
  moveLayer,
  removeLayer,
  setActiveAtlas,
  setFocus,
  setState,
  togglePin,
  updateLayer,
  useStore,
} from '../app/store.js';
import {atlasName, useT} from '../app/i18n.js';
import {getLoadedAtlas} from '../data/registry.js';
import {PIN_COLORS} from '../engine/colors.js';
import {resolveRoi} from '../engine/roi.js';
import {pinTitle, letter, pinSource} from '../app/comparisons.js';

function Slider({value, min = 0, max = 1, step = 0.01, onChange, label}) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <input
      className="slider"
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      style={{'--fill': `${percent}%`}}
      onChange={event => onChange(Number(event.target.value))}
    />
  );
}

function LayerRow({layer, index, count}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const registry = useStore(state => state.registry);
  const activeAtlas = useStore(state => state.activeAtlas);
  useStore(state => state.atlasTick);
  const atlas = layer.kind === 'atlas' ? registry.byId.get(layer.atlasId) : null;
  const loaded = !atlas || Boolean(getLoadedAtlas(layer.atlasId));
  const title = atlas ? atlasName(atlas, lang) : layer.title;
  const active = atlas && activeAtlas === atlas.id;
  const step = layer.max < 1 ? 10 ** (Math.floor(Math.log10(layer.max || 1)) - 2) : 0.01;
  const asset = useStore(s => s.images.find(i => i.layer?.id === layer.id));
  const [tail, setTail] = useState('both');
  const ephemeral = layer.id === 'map:term' || layer.id === 'points:paper';

  return (
    <li className={`layer${layer.visible ? '' : ' is-hidden'}${active ? ' is-active' : ''}`}>
      <div className="layer-top">
        <button
          className="icon-btn"
          onClick={() => updateLayer(layer.id, {visible: !layer.visible})}
          aria-label={`${t(layer.visible ? 'layers.hide' : 'layers.show')} ${title}`}
          title={t(layer.visible ? 'layers.hide' : 'layers.show')}
        >
          {layer.visible ? <Eye size={15} strokeWidth={1.8} /> : <EyeOff size={15} strokeWidth={1.8} />}
        </button>
        {atlas ? (
          <button
            className="layer-name"
            onClick={() => setActiveAtlas(atlas.id)}
            aria-pressed={active}
            title={t(active ? 'layers.listing' : 'layers.use')}
          >
            <span>{title}</span>
            {!loaded && <em>{t('layers.loading')}</em>}
          </button>
        ) : (
          <span className="layer-name is-static">
            <span>{title}</span>
            {layer.kind === 'points' && <em>{t('layers.points', {n: layer.points.length / 3})}</em>}
          </span>
        )}
        <span className="layer-tools">
          <button
            className="icon-btn"
            disabled={index === 0}
            onClick={() => moveLayer(layer.id, 1)}
            aria-label={`${t('layers.up')}: ${title}`}
            title={t('layers.up')}
          >
            <ChevronUp size={14} />
          </button>
          <button
            className="icon-btn"
            disabled={index === count - 1}
            onClick={() => moveLayer(layer.id, -1)}
            aria-label={`${t('layers.down')}: ${title}`}
            title={t('layers.down')}
          >
            <ChevronDown size={14} />
          </button>
          {!ephemeral && (
            <button
              className="icon-btn"
              onClick={() => removeLayer(layer.id)}
              aria-label={`${t('layers.remove')}: ${title}`}
              title={t('layers.remove')}
            >
              <X size={14} />
            </button>
          )}
        </span>
      </div>
      {layer.kind !== 'points' && (
        <div className="layer-controls">
          {(layer.kind === 'atlas' || layer.kind === 'labels') && (
            <div className="seg" role="group">
              <button aria-pressed={layer.mode === 'fill'} onClick={() => updateLayer(layer.id, {mode: 'fill'})}>
                {t('layers.fill')}
              </button>
              <button aria-pressed={layer.mode === 'outline'} onClick={() => updateLayer(layer.id, {mode: 'outline'})}>
                {t('layers.outline')}
              </button>
            </div>
          )}
          {layer.kind === 'map' && (
            <label className="layer-threshold">
              <span>
                {layer.id === 'map:term' ? 'z' : layer.signed ? '|x|' : 'x'} ≥{' '}
                <b className="num">{Number(layer.threshold.toPrecision(4))}</b>
              </span>
              <Slider
                value={layer.threshold}
                min={0}
                max={layer.max}
                step={step}
                label={t('term.threshold')}
                onChange={threshold => updateLayer(layer.id, {threshold})}
              />
            </label>
          )}
          <Slider
            value={layer.opacity}
            label={`${t('layers.opacity')}: ${title}`}
            onChange={opacity => updateLayer(layer.id, {opacity})}
          />
          <span className="layer-value num">{Math.round(layer.opacity * 100)}</span>
        </div>
      )}
      {asset && (
        <details className="make-mask">
          <summary>{t('import.create')}</summary>
          <input
            type="number"
            className="field"
            aria-label={t('layers.thresholdValue')}
            min="0"
            max={layer.max}
            step="any"
            value={layer.threshold}
            onChange={e =>
              updateLayer(layer.id, {threshold: Math.min(layer.max, Math.max(0, Number(e.target.value) || 0))})
            }
          />
          {layer.signed && (
            <select
              className="field"
              value={tail}
              aria-label={t('import.threshold')}
              onChange={e => setTail(e.target.value)}
            >
              {['both', 'positive', 'negative'].map(option => (
                <option key={option} value={option}>
                  {t('import.' + option)}
                </option>
              ))}
            </select>
          )}
          <button
            className="btn"
            disabled={layer.threshold <= 0}
            onClick={() =>
              importImage(
                asset.file,
                {threshold: layer.threshold, tail},
                layer.title +
                  ' · ' +
                  (tail === 'both' ? '|x| ≥ ' : tail === 'positive' ? 'x ≥ ' : 'x ≤ −') +
                  layer.threshold +
                  '.nii',
              )
            }
          >
            {t('import.create')}
          </button>
        </details>
      )}
    </li>
  );
}

export function PinsPanel() {
  const t = useT();
  const lang = useStore(state => state.lang);
  const pins = useStore(state => state.pins);
  useStore(state => state.atlasTick);
  if (!pins.length) return null;
  return (
    <section className="pins">
      <div className="pins-head">
        <h2>{t('pins.title')}</h2>
        <button className="btn" disabled={pins.length < 2} onClick={() => setFocus({type: 'compare'})}>
          {t('compare.open', {n: pins.length})}
        </button>
      </div>
      <ul>
        {pins.map((pin, n) => {
          const roi = resolveRoi(pin.type === 'sphere' ? pin : {type: 'region', ...pin});
          if (!roi) return null;
          return (
            <li key={roi.key} className="pin-row">
              <button
                onClick={() =>
                  roi.type === 'region' ? focusRegion(roi.atlas.id, roi.region.id) : focusSphere(roi.center, roi.radius)
                }
              >
                <i className="pin-ring" style={{borderColor: `rgb(${PIN_COLORS[n % PIN_COLORS.length].join(',')})`}} />
                <span title={pinSource(roi)}>
                  {letter(n)} · {pinTitle(roi, lang)} <small>{pinSource(roi)}</small>
                </span>
              </button>
              <button
                className="icon-btn"
                onClick={() => togglePin(pin)}
                aria-label={`${t('focus.unpin')}: ${pinTitle(roi, lang)}`}
                title={t('focus.unpin')}
              >
                <X size={13} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function LayerPanel() {
  const t = useT();
  const layers = useStore(state => state.layers);
  const stack = [...layers].reverse();
  const overflow = ['atlas', 'map'].some(
    (kind, i) => layers.filter(l => l.kind === kind && l.visible && l.opacity > 0).length > [5, 2][i],
  );
  return (
    <section className="layers">
      <header className="panel-head">
        <h2>{t('layers.title')}</h2>
        <button className="btn" onClick={() => setState({panel: 'library'})}>
          <Plus size={14} strokeWidth={2} />
          {t('layers.add')}
        </button>
      </header>
      {overflow && <p className="notice">{t('layers.capacity')}</p>}
      <ul className="layer-list">
        {stack.map((layer, index) => (
          <LayerRow key={layer.id} layer={layer} index={index} count={stack.length} />
        ))}
        {!layers.some(layer => layer.kind === 'atlas') && <li className="layer-empty">{t('layers.empty')}</li>}
        <li className="layer is-fixed">
          <div className="layer-top">
            <span className="icon-btn" aria-hidden="true">
              <Eye size={15} strokeWidth={1.8} />
            </span>
            <span className="layer-name is-static">
              <span>{t('layers.template')}</span>
            </span>
          </div>
        </li>
      </ul>
    </section>
  );
}
