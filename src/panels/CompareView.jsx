import {useEffect, useMemo, useState} from 'react';
import {Download, BookmarkPlus} from 'lucide-react';
import {getState, focusRegion, focusSphere, setView, setState, useStore} from '../app/store.js';
import {formatPoint, formatVolume, useT} from '../app/i18n.js';
import {PIN_COLORS} from '../engine/colors.js';
import {resolveRoi} from '../engine/roi.js';
import {downloadMask} from '../engine/export.js';
import {
  pinTitle,
  pinSource,
  resolution,
  workerInput,
  describeResult,
  letter,
  exportResult,
} from '../app/comparisons.js';

const metric = n => (n == null ? '—' : n > 0 && n < 0.005 ? '<0.005' : n < 1 && n > 0.995 ? '>0.995' : n.toFixed(2));
const pairName = p => letter(p.i) + ' ∩ ' + letter(p.j);

function PairTable({result, download, locate, pair}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  return (
    <table className="overlap-table pairs">
      <thead>
        <tr>
          <th>{t('compare.pair')}</th>
          <th>{t('compare.shared')}</th>
          <th>Dice</th>
          <th>Jaccard</th>
        </tr>
      </thead>
      <tbody>
        {result.pairs.map(p => (
          <tr key={pairName(p)}>
            <th scope="row">
              {locate && p.both > 0 ? (
                <button
                  className="pair-jump"
                  onClick={() => locate(p)}
                  aria-pressed={pair?.[0] === p.i && pair?.[1] === p.j}
                  aria-label={t('compare.locate') + ' ' + pairName(p)}
                  title={t('compare.locate')}
                >
                  {pairName(p)}
                </button>
              ) : (
                pairName(p)
              )}
            </th>
            <td className="num">
              {download && p.both > 0 ? (
                <button
                  className="link-row"
                  onClick={() => download(p)}
                  title={t('compare.intersection')}
                  aria-label={t('compare.intersection') + ' ' + pairName(p)}
                >
                  {formatVolume(p.sharedMm3, lang)} <Download size={12} />
                </button>
              ) : p.both === null ? (
                '—'
              ) : (
                formatVolume(p.sharedMm3, lang)
              )}
            </td>
            <td className="num">{metric(p.dice)}</td>
            <td className="num">{metric(p.jaccard)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ResultHistory() {
  const t = useT();
  const lang = useStore(s => s.lang);
  const history = useStore(s => s.comparisons);
  return history.map((result, index) => (
    <details className="disclosure" key={index}>
      <summary>
        {t(result.recomputed ? 'compare.recomputed' : 'compare.original')} · {resolution(result.grid)} ·{' '}
        {new Date(result.date).toLocaleString(lang)}
      </summary>
      {result.inputs.map(input => (
        <p key={input.id}>
          {input.id} · {lang === 'zh' ? input.zh : input.name} ({input.key})
        </p>
      ))}
      <PairTable result={result} />
      <div className="focus-actions">
        <button className="btn" onClick={() => setView({pins: result.pins, sampling: result.sampling})}>
          {t('compare.restore')}
        </button>
        <button className="btn" onClick={() => exportResult(result, 'json')}>
          {t('compare.meta')}
        </button>
      </div>
    </details>
  ));
}

function Matrix({rois, sampling, pins}) {
  const t = useT();
  const lang = useStore(s => s.lang);
  const history = useStore(s => s.comparisons);
  const [answer, setAnswer] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const pair = useStore(s => s.pair);
  const intersection = useStore(s => s.intersection);
  const [request, setRequest] = useState(null);
  const [downloadFailed, setDownloadFailed] = useState(false);
  useEffect(() => {
    let worker;
    const fail = () => setAnswer({error: true});
    try {
      worker = new Worker(new URL('../engine/compare.worker.js', import.meta.url), {type: 'module'});
      worker.onmessage = ({data}) => {
        setAnswer(data);
        worker.terminate();
      };
      worker.onerror = fail;
      worker.postMessage({rois: rois.map(workerInput), sampling});
    } catch {
      fail();
    }
    return () => worker?.terminate();
  }, [sampling, attempt, rois]);
  useEffect(() => {
    if (!answer?.pairs || (!request && !pair)) return;
    const p = request || answer.pairs.find(row => row.i === pair[0] && row.j === pair[1]);
    if (!p?.both) {
      setView({pair: null, intersection: null});
      setDownloadFailed(true);
      return;
    }
    if (!request && getState().intersection) return;
    const worker = new Worker(new URL('../engine/compare.worker.js', import.meta.url), {type: 'module'});
    const failed = () => {
      setRequest(null);
      setDownloadFailed(true);
    };
    worker.onerror = failed;
    worker.onmessage = ({data}) => {
      if (!data.mask || !data.point) {
        failed();
        return;
      }
      if (request?.download) {
        downloadMask(data.mask, 'overlap-' + letter(p.i) + '-' + letter(p.j), answer.grid);
      } else {
        const state = getState();
        if (state.focus?.type !== 'compare' || state.pins !== pins || state.sampling !== sampling) return;
        const jump = request
          ? {
              cursor: data.point.map(v => Math.round(v * 10) / 10),
              layout: state.layout === '3d' ? 'both' : state.layout,
              sheet: null,
            }
          : {};
        setView({
          ...jump,
          pair: [p.i, p.j],
          intersection: {mask: data.mask, grid: answer.grid, point: data.point, key: pairName(p)},
        });
      }
      setDownloadFailed(false);
      setRequest(null);
    };
    worker.postMessage({rois: [rois[p.i], rois[p.j]].map(workerInput), grid: answer.grid});
    return () => worker.terminate();
  }, [answer, request, rois, pins, sampling, pair]);
  if (answer?.error)
    return (
      <div role="alert">
        {t('compare.failed')}{' '}
        <button
          className="btn"
          onClick={() => {
            setAnswer(null);
            setAttempt(n => n + 1);
          }}
        >
          {t('common.retry')}
        </button>
      </div>
    );
  if (!answer) return <p role="status">{t('common.loading')}</p>;
  const result = describeResult(rois, answer, sampling, pins);
  const same = row => row.inputs.map(x => x.key).join('|') === rois.map(r => r.key).join('|');
  const saved = history.some(row => same(row) && row.sampling === sampling);
  const keep = () =>
    setState({comparisons: [{...result, date: new Date().toISOString(), recomputed: history.some(same)}, ...history]});
  const cells = rois.map(() => rois.map(() => null));
  for (const p of answer.pairs) cells[p.i][p.j] = cells[p.j][p.i] = p;
  return (
    <>
      <p className="tab-lead">
        {t(answer.sharedGrid ? 'compare.native' : 'compare.sample')} · {resolution(answer.grid)} · MNI152NLin6Asym
      </p>
      {!answer.sharedGrid && <p className="muted">{t('compare.sampling')}</p>}
      {answer.counts.includes(0) && (
        <p className="notice" role="alert">
          {t('compare.lost')}
        </p>
      )}
      <h3 className="section-title">{t('compare.matrix')}</h3>
      <div className="matrix-scroll">
        <table className="matrix">
          <thead>
            <tr>
              <th />
              {rois.map((roi, n) => (
                <th key={roi.key} scope="col">
                  {letter(n)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rois.map((roi, i) => (
              <tr key={roi.key}>
                <th scope="row">
                  <button
                    className="link-row"
                    onClick={() =>
                      roi.type === 'region'
                        ? focusRegion(roi.atlas.id, roi.region.id)
                        : focusSphere(roi.center, roi.radius)
                    }
                  >
                    <i
                      className="pin-ring"
                      style={{borderColor: 'rgb(' + PIN_COLORS[i % PIN_COLORS.length].join(',') + ')'}}
                    />
                    <span>
                      {letter(i)} · {pinTitle(roi, lang)}
                      <small>
                        {pinSource(roi)} · {formatVolume(result.inputs[i].sampledMm3, lang)}
                      </small>
                    </span>
                  </button>
                </th>
                {cells[i].map((p, j) => (
                  <td
                    key={j}
                    className="num"
                    style={
                      p?.dice
                        ? {background: 'color-mix(in srgb, var(--sun) ' + Math.round(p.dice * 52) + '%, transparent)'}
                        : undefined
                    }
                  >
                    {p ? metric(p.dice) : '·'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="section-title">{t('compare.result')}</h3>
      <PairTable result={result} download={p => setRequest({...p, download: true})} locate={setRequest} pair={pair} />
      {result.pairs.length === 1 && result.pairs[0].both > 0 && (
        <div className="pair-selection">
          <button className="btn" onClick={() => setRequest(result.pairs[0])}>
            {t('compare.locate')}
          </button>
        </div>
      )}
      {result.pairs.length === 1 && result.pairs[0].both !== null && (
        <p className="tab-foot">
          {t('compare.exclusive')} ·{' '}
          {result.inputs
            .map(
              input => input.id + ' ' + formatVolume(Math.max(0, input.sampledMm3 - result.pairs[0].sharedMm3), lang),
            )
            .join(' · ')}
        </p>
      )}
      {intersection && (
        <p className="tab-lead" role="status">
          <i className="swatch intersection-color" /> {t('compare.shown', {pair: intersection.key})}{' '}
          {formatPoint(intersection.point)}{' '}
          <button className="text-action" onClick={() => setView({pair: null, intersection: null})}>
            {t('compare.hide')}
          </button>
        </p>
      )}
      {request && <p role="status">{t('common.loading')}</p>}
      {downloadFailed && <p role="alert">{t('compare.jumpError')}</p>}
      <div className="focus-actions">
        <button className="btn btn-primary" disabled={saved} onClick={keep}>
          <BookmarkPlus size={15} />
          {t(saved ? 'compare.saved' : 'compare.save')}
        </button>
        <button className="btn" onClick={() => exportResult(result, 'csv')}>
          <Download size={15} />
          CSV
        </button>
        <button className="btn" onClick={() => exportResult(result, 'json')}>
          {t('compare.meta')}
        </button>
        <button className="btn" onClick={() => setState({panel: 'report', exportResult: result})}>
          {t('export.matrix')}
        </button>
      </div>
      <p className="tab-foot">{t(saved ? 'compare.savedBody' : 'compare.overlap')}</p>
    </>
  );
}

export default function CompareView() {
  const t = useT();
  const pins = useStore(s => s.pins);
  const sampling = useStore(s => s.sampling);
  useStore(s => s.atlasTick);
  const ready = pins.every(pin => resolveRoi(pin.type === 'sphere' ? pin : {...pin, type: 'region'}));
  // Loading unrelated background atlases must not start another calculation.
  const rois = useMemo(
    () => (ready ? pins.map(pin => resolveRoi(pin.type === 'sphere' ? pin : {...pin, type: 'region'})) : []),
    [pins, ready],
  );
  return (
    <section className="focus">
      <h2 className="focus-title">{t('compare.title')}</h2>
      {pins.length < 2 ? (
        <p className="tab-lead">{t('compare.empty')}</p>
      ) : !ready ? (
        <p role="status">{t('common.loading')}</p>
      ) : (
        <>
          <label className="sampling">
            {t('compare.grid')}
            <select className="focus-radius" value={sampling} onChange={e => setView({sampling: e.target.value})}>
              <option value="auto">{t('compare.auto')}</option>
              <option value="1">1 mm</option>
              <option value="2">2 mm</option>
            </select>
          </label>
          <Matrix key={sampling + rois.map(r => r.key).join('|')} rois={rois} sampling={sampling} pins={pins} />
        </>
      )}
      <ResultHistory />
      {pins.length > 0 && (
        <button className="btn btn-quiet" onClick={() => setView({pins: []})}>
          {t('compare.clear')}
        </button>
      )}
    </section>
  );
}
