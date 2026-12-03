import {focusPaper, useStore} from '../app/store.js';
import {useT} from '../app/i18n.js';

export const shortAuthors = authors => {
  const names = String(authors || '').split(',').map(name => name.trim()).filter(Boolean);
  if (names.length <= 2) return names.join(', ');
  return `${names[0]} et al.`;
};

export default function PaperItem({paper}) {
  const t = useT();
  useStore(state => state.lang);
  return (
    <button className="paper" onClick={() => focusPaper(paper.pmid)}>
      <span className="paper-title">{paper.title}</span>
      <span className="paper-meta">
        <span>{shortAuthors(paper.authors)}</span>
        <span className="journal">{paper.journal}</span>
        <span className="num">{paper.year || ''}</span>
        {paper.hits > 0 && <span className="hits num">{t('papers.peaksHere', {n: paper.hits})}</span>}
      </span>
    </button>
  );
}
