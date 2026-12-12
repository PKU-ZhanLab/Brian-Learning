import {focusPaper, useStore} from '../app/store.js';
import {CitationCount} from './PaperFilters.jsx';
import {useT} from '../app/i18n.js';

export const shortAuthors = authors => {
  const names = String(authors || '')
    .split(',')
    .map(name => name.trim())
    .filter(Boolean);
  if (names.length <= 2) return names.join(', ');
  return `${names[0]} et al.`;
};

export default function PaperItem({paper}) {
  const t = useT();
  const zh = useStore(state => state.lang) === 'zh';
  return (
    <button className="paper" onClick={() => focusPaper(paper.pmid)}>
      <span className="paper-title">{paper.title}</span>
      <span className="paper-meta">
        <span>{shortAuthors(paper.authors)}</span>
        <span className="journal">{paper.journal}</span>
        <span className="num">{paper.year || ''}</span>
        {paper.titleMatch > 0 && (
          <span className="title-hit">
            {
              (zh
                ? ['', '题名含脑区', '题名含功能词', '题名含功能词和脑区']
                : ['', 'Region in title', 'Term in title', 'Term & region in title'])[paper.titleMatch]
            }
          </span>
        )}
        {Object.hasOwn(paper, 'cited') && <CitationCount n={paper.cited} />}
        {paper.hits > 0 && <span className="hits num">{t('papers.peaksHere', {n: paper.hits})}</span>}
      </span>
    </button>
  );
}
