import {useEffect, useRef, useState} from 'react';
import {getState, useStore, setState} from '../app/store.js';
import {useT} from '../app/i18n.js';
import {loadCandidate, acceptImage} from '../app/importImage.js';
import {MAX_LABELS, SPACE} from '../engine/localImage.js';
import {resolution} from '../app/comparisons.js';
import {Dialog} from './AtlasLibrary.jsx';

const codes = {1: 'Scanner', 2: 'Aligned', 3: 'Talairach', 4: 'MNI152', 5: 'Other template'};
const errors = ['too-large', 'no-values', 'empty-mask', 'not-3d', 'no-orientation'];
function errorKey(message) {
  return errors.includes(message) ? 'import.' + message : 'toast.import-failed';
}
function Preview({candidate}) {
  const t = useT();
  const {
    image: {
      shape: [nx, ny, nz],
      min,
      max,
      data,
      peakAt,
    },
  } = candidate;
  const [index, setIndex] = useState(Math.floor(peakAt / (nx * ny)));
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    const w = Math.min(nx, 768),
      h = Math.min(ny, 768);
    const pixels = ctx.createImageData(w, h);
    const peak = Math.max(Math.abs(min), Math.abs(max));
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const n = 4 * (i + w * j);
        const value = data[index * nx * ny + (ny - 1 - Math.floor((j * ny) / h)) * nx + Math.floor((i * nx) / w)];
        const v = Math.round(Math.pow(Math.abs(value) / peak, 0.55) * 255);
        pixels.data[n] = value < 0 ? v * 0.4 : v;
        pixels.data[n + 1] = value < 0 ? v * 0.75 : v;
        pixels.data[n + 2] = v;
        pixels.data[n + 3] = 255;
      }
    ctx.putImageData(pixels, 0, 0);
  }, [nx, ny, nz, index, min, max, data]);
  return (
    <div className="native-preview">
      <canvas ref={ref} width={Math.min(nx, 768)} height={Math.min(ny, 768)} aria-label={t('import.preview')} />
      <label>
        {t('import.slice')} {index + 1} / {nz}
        <input
          type="range"
          aria-label={t('import.slice')}
          min="0"
          max={nz - 1}
          value={index}
          onChange={e => setIndex(+e.target.value)}
        />
      </label>
      <small>{t('import.rawWarning')}</small>
    </div>
  );
}

export default function ImportDialog() {
  const t = useT();
  const request = useStore(s => s.pendingImage);
  const [candidate, setCandidate] = useState(null);
  const [error, setError] = useState(null);
  const [source, setSource] = useState('');
  const [kind, setKind] = useState('map');
  const [confirmed, setConfirmed] = useState(false);
  const tail = request.derivation?.tail;
  const close = () => setState({panel: null, pendingImage: null});
  useEffect(() => {
    const {file, name, id, derivation} = request;
    const controller = new AbortController();
    loadCandidate(file, name, id, controller.signal, derivation)
      .then(c => {
        if (controller.signal.aborted) return;
        setKind(c.atlas ? 'labels' : 'map');
        setCandidate(c);
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(errorKey(err.message));
      });
    return () => controller.abort();
  }, [request]);
  const image = candidate?.image;
  const needsSource = image?.spaceCode !== 4;
  const submit = event => {
    event.preventDefault();
    if (!confirmed || !candidate?.eligible || getState().pendingImage !== request) return;
    try {
      acceptImage(candidate, {kind, source: source.trim(), confirmed, space: SPACE});
    } catch (error) {
      setError(errorKey(error.message));
    }
  };
  return (
    <Dialog title={t('import.preview')} onClose={close} wide>
      <form onSubmit={submit} className="image-form">
        <h3>{request.name}</h3>
        {error && (
          <p role="alert" className="notice">
            {t(error)}
          </p>
        )}
        {!candidate && !error && <p role="status">{t('import.inspect')}</p>}
        {candidate && (
          <div className="image-review">
            <Preview candidate={candidate} />
            <div>
              <p>
                {image.shape.join(' × ')} ·{' '}
                {image.units >= 1 && image.units <= 3 ? resolution(candidate.grid) : t('import.unknown')}
              </p>
              <p>
                {t('import.values')} {Number(image.min.toPrecision(5))} – {Number(image.max.toPrecision(5))}
              </p>
              <p>
                {image.sform > 0 ? 'sform' : 'qform'} {image.spaceCode} · {codes[image.spaceCode] || '—'}
              </p>
              {image.invalid > 0 && <p>{t('import.invalid', {n: image.invalid})}</p>}
              {!candidate.eligible ? (
                <p className="notice">{t('import.review')}</p>
              ) : (
                <>
                  {image.ids.length > MAX_LABELS && <p className="notice">{t('import.many')}</p>}
                  {!request.derivation ? (
                    <label>
                      {t('import.kind')}
                      <select className="field" value={kind} onChange={e => setKind(e.target.value)}>
                        {candidate.atlas && <option value="labels">{t('import.labels')}</option>}
                        <option value="map">{t('import.map')}</option>
                      </select>
                    </label>
                  ) : (
                    <p>
                      {t('import.threshold')} · {t('import.' + tail)} {tail === 'negative' ? '≤ −' : '≥ '}
                      {request.derivation.threshold}
                    </p>
                  )}
                  <label>
                    {t('import.provenance')} {!needsSource && <small>({t('import.optional')})</small>}
                    <input
                      className="field"
                      type="text"
                      value={source}
                      maxLength={500}
                      required={needsSource}
                      onChange={e => setSource(e.target.value)}
                      placeholder={t('import.provenanceHint')}
                    />
                  </label>
                  <p className="muted">{t('import.why')}</p>
                  <label className="check-row">
                    <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
                    <span>{t('import.confirm')}</span>
                  </label>
                </>
              )}
            </div>
          </div>
        )}
        <div className="form-actions">
          <span className="muted">{t('import.local')}</span>
          <button className="btn" type="button" onClick={close}>
            {t('import.cancel')}
          </button>
          {candidate?.eligible && (
            <button type="submit" className="btn btn-primary" disabled={!confirmed || (needsSource && !source.trim())}>
              {t('import.action')}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
