import {useEffect, useRef} from 'react';
import {Check, Plus, X} from 'lucide-react';
import {addAtlasLayer, atlasLayerId, removeLayer, setState, useStore} from '../app/store.js';
import {openLearning} from '../app/learning.js';
import {atlasName, useT} from '../app/i18n.js';

const KINDS = ['user', 'macro', 'cyto', 'func', 'conn', 'wm', 'lobar'];

export function Dialog({title, onClose, children, wide}) {
  const t = useT();
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus();
    const onKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key === 'Tab') {
        const elements = [
          ...ref.current.querySelectorAll(
            'a[href], button:not(:disabled), input:not(:disabled), select, textarea, summary, [tabindex="0"]',
          ),
        ].filter(el => el.getClientRects().length);
        if (!elements.length) return;
        const first = elements[0],
          last = elements.at(-1);
        if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);
  return (
    <div className="scrim" onPointerDown={event => event.target === event.currentTarget && onClose()}>
      <div
        className={`dialog${wide ? ' is-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        <div className="dialog-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={16} />
          </button>
        </div>
        <div className="dialog-body">{children}</div>
      </div>
    </div>
  );
}

export default function AtlasLibrary() {
  const t = useT();
  const lang = useStore(state => state.lang);
  const registry = useStore(state => state.registry);
  const layers = useStore(state => state.layers);
  useStore(state => state.atlasTick);
  const close = () => setState({panel: null});
  const listed = new Set(layers.filter(layer => layer.kind === 'atlas').map(layer => layer.atlasId));

  return (
    <Dialog title={t('library.title')} onClose={close} wide>
      <p className="dialog-lead">
        {t('library.lead')}{' '}
        <button className="text-action" onClick={() => openLearning('papers', 'guide:parcellation')}>
          {lang === 'zh' ? '比较 FreeSurfer 和 HCP 的分区方法' : 'Compare FreeSurfer and HCP methods'} ↗
        </button>
      </p>
      {KINDS.map(kind => {
        const atlases = registry.atlases.filter(atlas => atlas.kind === kind);
        if (!atlases.length) return null;
        return (
          <section key={kind} className="library-group">
            <h3>{t(`library.kind.${kind}`)}</h3>
            <ul>
              {atlases.map(atlas => {
                const added = listed.has(atlas.id);
                return (
                  <li key={atlas.id} className="library-item">
                    <div className="library-main">
                      <h4>{atlasName(atlas, lang)}</h4>
                      <p>{atlas.about[lang] || atlas.about.en}</p>
                      <p className="library-meta">
                        <span className="num">{t('library.regions', {n: atlas.count})}</span>
                        <span>{t(`library.align.${atlas.alignment}`)}</span>
                        <span>{atlas.license}</span>
                        {atlas.id === 'hcp' && (
                          <a
                            href={import.meta.env.BASE_URL + 'data/licenses/HCP-TERMS.txt'}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {lang === 'zh' ? 'HCP 使用条款' : 'HCP terms'}
                          </a>
                        )}
                      </p>
                      {atlas.cite && (
                        <details>
                          <summary>{t('library.cite')}</summary>
                          <p>
                            {atlas.cite}{' '}
                            {atlas.doi && (
                              <a href={`https://doi.org/${atlas.doi}`} target="_blank" rel="noreferrer">
                                doi:{atlas.doi}
                              </a>
                            )}
                          </p>
                          <p>
                            <a href={atlas.source} target="_blank" rel="noreferrer">
                              {t('library.source')}
                            </a>
                          </p>
                        </details>
                      )}
                    </div>
                    {added ? (
                      <button
                        className="btn library-toggle is-added"
                        onClick={() => removeLayer(atlasLayerId(atlas.id))}
                        title={t('library.remove')}
                      >
                        <Check size={14} strokeWidth={2.2} />
                        {t('library.added')}
                      </button>
                    ) : (
                      <button className="btn btn-primary library-toggle" onClick={() => addAtlasLayer(atlas.id)}>
                        <Plus size={14} strokeWidth={2.2} />
                        {t('library.add')}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Dialog>
  );
}
