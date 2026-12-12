import {SaveItem, ReadingButton} from './SaveItem.jsx';
import {useMemo, useState} from 'react';
import {useStore} from '../app/store.js';
import {useT} from '../app/i18n.js';
import {structuresForRoi} from '../data/curated.js';
import {useCurated} from './NotesTab.jsx';

export default function CuratedPapers({roi}) {
  const t = useT();
  const lang = useStore(state => state.lang);
  const tick = useStore(state => state.atlasTick);
  const {curated} = useCurated();
  const [modality, setModality] = useState('');

  const rows = useMemo(() => {
    if (!curated) return [];
    const seen = new Map();
    for (const match of structuresForRoi(curated, roi)) {
      for (const entry of curated.papersByStructure.get(match.id) || []) {
        if (!seen.has(entry.paper.id)) seen.set(entry.paper.id, entry);
      }
    }
    return [...seen.values()].sort(
      (a, b) => (curated.references[b.paper.ref]?.year || 0) - (curated.references[a.paper.ref]?.year || 0),
    );
  }, [curated, roi, tick]);

  if (!rows.length) return null;
  const modalities = [...new Set(rows.flatMap(row => row.paper.modalities))];
  const shown = modality ? rows.filter(row => row.paper.modalities.includes(modality)) : rows;
  const label = id => curated.modalities[id]?.[lang] || id;

  return (
    <section className="curated">
      <h3 className="section-title">
        {t('papers.curated')}
        <small className="num">{rows.length}</small>
      </h3>
      <div className="chips" role="group" aria-label={t('papers.modality')}>
        {modalities.map(id => (
          <button
            key={id}
            className="chip"
            aria-pressed={modality === id}
            onClick={() => setModality(modality === id ? '' : id)}
          >
            {label(id)}
          </button>
        ))}
      </div>
      <ul className="paper-list">
        {shown.map(({paper, region}) => {
          const reference = curated.references[paper.ref];
          if (!reference) return null;
          const href = reference.pmid
            ? `https://pubmed.ncbi.nlm.nih.gov/${reference.pmid}/`
            : reference.doi
              ? `https://doi.org/${reference.doi}`
              : reference.url;
          return (
            <li key={paper.id} className="curated-item">
              <a className="paper-title" href={href} target="_blank" rel="noreferrer">
                {reference.title}
              </a>
              <p className="paper-meta">
                <span>{reference.authors}</span>
                <span className="journal">{reference.journal}</span>
                <span className="num">{reference.year}</span>
              </p>
              <p className="chips">
                {paper.modalities.map(id => (
                  <span key={id} className="chip is-modality">
                    {label(id)}
                  </span>
                ))}
                <span className="chip">{paper.type?.[lang] || paper.type?.en}</span>
                <span className="chip">{paper.strength?.[lang] || paper.strength?.en}</span>
              </p>
              {reference.summary?.[lang] && <p className="curated-summary">{reference.summary[lang]}</p>}
              <div className="reading-row">
                <ReadingButton item={'c:' + paper.id} />
                <SaveItem item={'c:' + paper.id} label={reference.title} />
              </div>
              {region.limits && (
                <details>
                  <summary>{t('papers.limits')}</summary>
                  <p>{region.limits[lang] || region.limits.en}</p>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
