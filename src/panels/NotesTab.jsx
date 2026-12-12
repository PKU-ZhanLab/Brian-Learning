import {useEffect, useMemo, useState} from 'react';
import {useStore, setView} from '../app/store.js';
import {useT} from '../app/i18n.js';
import {loadCurated, structuresForRoi} from '../data/curated.js';

const FIELDS = ['anatomy', 'function', 'cognition', 'clinical'];

export function useCurated() {
  const [state, setState] = useState({status: 'loading', curated: null});
  useEffect(() => {
    let alive = true;
    loadCurated().then(
      curated => alive && setState({status: 'ready', curated}),
      () => alive && setState({status: 'error', curated: null}),
    );
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

export function Reference({reference}) {
  if (!reference) return null;
  const href = reference.pmid
    ? `https://pubmed.ncbi.nlm.nih.gov/${reference.pmid}/`
    : reference.doi
      ? `https://doi.org/${reference.doi}`
      : reference.url;
  const text = `${reference.authors} ${reference.year}`;
  return href ? (
    <a href={href} target="_blank" rel="noreferrer">
      {text}
    </a>
  ) : (
    <span>{text}</span>
  );
}

export function LearningNote({roi}) {
  const {curated} = useCurated();
  const lang = useStore(state => state.lang);
  const t = useT();
  if (!curated || roi.type !== 'region' || roi.atlas.custom) return null;
  const id = curated.byAtlasRegion.get(roi.atlas.id + ':' + roi.region.id);
  const structure = curated.structures[id];
  if (!structure) return null;
  const text = ['anatomy', 'function']
    .map(key => structure.notes[key]?.[lang] || structure.notes[key]?.en)
    .filter(Boolean);
  if (!text.length) return null;
  return (
    <div className="learning-note">
      {text.join(lang === 'zh' ? '' : ' ')}{' '}
      <button className="text-action" onClick={() => setView({tab: 'notes'})}>
        {t('entry.more')}
      </button>
    </div>
  );
}

export default function NotesTab({roi}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const tick = useStore(state => state.atlasTick);
  const {status, curated} = useCurated();
  const matches = useMemo(() => (curated ? structuresForRoi(curated, roi) : []), [curated, roi, tick]);

  const ids = new Set(matches.map(match => match.id));
  const debates = curated ? curated.debates.filter(debate => debate.structures.some(id => ids.has(id))) : [];

  if (status === 'loading') return <div className="skeleton" style={{width: '60%'}} aria-busy="true" />;
  if (status === 'error') return <p className="muted">{t('notes.failed')}</p>;
  if (!matches.length) return <p className="tab-lead">{t('notes.none')}</p>;

  return (
    <div className="notes">
      <p className="tab-lead">{t('notes.lead')}</p>
      {matches.map(match => {
        const structure = curated.structures[match.id];
        return (
          <article key={match.id} className="note">
            {!match.direct && (
              <h3 className="section-title">
                {structure.name[lang] || structure.name.en}
                <small>{t('notes.share', {p: Math.round(match.share * 100)})}</small>
              </h3>
            )}
            {structure.aliases.length > 0 && (
              <p className="note-aliases">{structure.aliases.join(lang === 'zh' ? '、' : ', ')}</p>
            )}
            <dl>
              {FIELDS.map(field => {
                const text = structure.notes[field]?.[lang] || structure.notes[field]?.en;
                if (!text) return null;
                const evidence = structure.evidence.filter(item => item.field === field);
                return (
                  <div key={field} className="note-field">
                    <dt>{t(`notes.${field}`)}</dt>
                    <dd>
                      <p>{text}</p>
                      {evidence.map((item, n) => (
                        <p key={n} className="note-evidence">
                          {item.claim[lang] || item.claim.en} <Reference reference={curated.references[item.ref]} />
                          {(item.scope[lang] || item.scope.en) && (
                            <span className="note-scope">{item.scope[lang] || item.scope.en}</span>
                          )}
                        </p>
                      ))}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </article>
        );
      })}
      {debates.map(debate => (
        <article key={debate.id} className="debate">
          <h3 className="section-title">
            {debate.title[lang] || debate.title.en}
            <small>{t('notes.debate')}</small>
          </h3>
          <ul>
            {debate.papers.map((item, n) => (
              <li key={n} className="note-evidence">
                {item.claim[lang] || item.claim.en} <Reference reference={curated.references[item.ref]} />
                <span className="note-scope">{curated.modalities[item.modality]?.[lang] || item.modality}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
      <p className="tab-foot">{t('notes.foot')}</p>
    </div>
  );
}
