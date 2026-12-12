import {Scope} from './Scope.jsx';
import {useEffect, useState} from 'react';
import {openLearning} from '../app/learning.js';
import {focusTerm, useStore} from '../app/store.js';
import {useDebounced, useLatest} from '../app/hooks.js';
import {formatCount, useT} from '../app/i18n.js';
import {termLabel} from '../app/terms.js';
import {decodeRoi} from '../engine/metaClient.js';

const KINDS = ['concept', 'clinical', 'anatomy'];
const percent = value => `${value < 0.0995 ? (value * 100).toFixed(1) : Math.round(value * 100)}%`;

export default function FunctionTab({roi}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const [kind, setKind] = useState('concept');
  const [expanded, setExpanded] = useState(false);
  const [state, setState] = useState({status: 'loading', key: ''});
  const key = useDebounced(roi.key, 140);
  const roiRef = useLatest(roi);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const current = roiRef.current;
    if (current.key !== key) return undefined;
    let alive = true;
    setState(previous => ({...previous, status: 'loading'}));
    decodeRoi(current).then(
      result => alive && setState({status: 'ready', key, result}),
      () => alive && setState({status: 'error', key}),
    );
    return () => {
      alive = false;
    };
  }, [key, roiRef, attempt]);

  useEffect(() => setExpanded(false), [key, kind]);

  if (state.key === roi.key && state.status === 'error') {
    return (
      <div>
        <p className="muted">{t('toast.lit-failed')}</p>
        <button className="btn" style={{marginTop: 10}} onClick={() => setAttempt(n => n + 1)}>
          {t('common.retry')}
        </button>
      </div>
    );
  }
  if (!state.result || state.key !== roi.key) {
    return (
      <div aria-busy="true">
        <p className="tab-lead">{t('fn.loading')}</p>
        {[72, 58, 64, 44, 52].map((width, n) => (
          <div key={n} className="skeleton" style={{width: `${width}%`, margin: '10px 0'}} />
        ))}
      </div>
    );
  }

  const {studies, terms} = state.result;
  const rows = terms.filter(term => term.kind === kind);
  const top = rows[0]?.z || 1;
  const shown = expanded ? rows : rows.slice(0, 12);
  const stale = state.status === 'loading' || state.key !== roi.key;

  return (
    <div style={stale ? {opacity: 0.55} : undefined} aria-busy={stale}>
      <Scope />
      {terms.length === 0 ? (
        <p className="tab-lead">{studies < 5 ? t('fn.none') : t('fn.noneTerms', {n: formatCount(studies, lang)})}</p>
      ) : (
        <>
          <p className="tab-lead">{t('fn.lead', {n: formatCount(studies, lang)})}</p>
          <div className="seg kind-switch" role="group">
            {KINDS.map(id => (
              <button key={id} aria-pressed={kind === id} onClick={() => setKind(id)}>
                {t(`fn.kind.${id}`)}
              </button>
            ))}
          </div>
          <div className="term-head">
            <span>{t('fn.col.term')}</span>
            <span>{t('fn.freq')}</span>
            <span>{t('fn.col.z')}</span>
          </div>
          <ul>
            {shown.map(row => (
              <li key={row.term}>
                <button
                  className="term-row"
                  onClick={() => focusTerm(row.term)}
                  title={`${t('fn.col.here')} ${percent(row.here)}, ${t('fn.col.else')} ${percent(row.elsewhere)}\n${t('fn.showMap')}`}
                >
                  <span className="term-name">{termLabel(row.term, lang)}</span>
                  <span className="term-bar">
                    <span className="num">
                      {percent(row.here)} / {percent(row.elsewhere)}
                    </span>
                    <i style={{width: `${Math.max(4, (row.z / top) * 100)}%`}} />
                  </span>
                  <span className="term-z num">{row.z.toFixed(1)}</span>
                </button>
              </li>
            ))}
          </ul>
          {rows.length === 0 && <p className="muted">{t('fn.noTerms')}</p>}
          {rows.length > 12 && !expanded && (
            <button className="btn btn-quiet" style={{marginTop: 6}} onClick={() => setExpanded(true)}>
              {t('fn.more', {n: rows.length - 12})}
            </button>
          )}
        </>
      )}
      <p className="tab-foot">
        {t('fn.caveat')}{' '}
        <button className="text-action" onClick={() => openLearning('papers', 'guide:inference')}>
          {lang === 'zh' ? '能从峰值推断功能吗？' : 'Can a peak identify a function?'} ↗
        </button>
      </p>
    </div>
  );
}
