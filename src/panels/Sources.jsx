import {ArrowUpRight} from 'lucide-react';
import {setFocus, setState, useStore, focusRegion, addAtlasLayer} from '../app/store.js';
import {useT, formatPoint} from '../app/i18n.js';
import {publications, recordUrl} from '../data/publications.js';
import {SaveItem, ReadingButton} from './SaveItem.jsx';
import Notebook from './Notebook.jsx';

export function ReadingLinks({records = publications}) {
  const t = useT();
  const lang = useStore(s => s.lang);
  return (
    <ul className="reading-links">
      {records.map(r => (
        <li key={r.id}>
          <button
            onClick={() => {
              setFocus({type: 'sources', id: r.id});
              setState({panel: null, sheet: matchMedia('(max-width:940px)').matches ? 'inspect' : null});
            }}
          >
            <span>{r.label[lang === 'zh' ? 0 : 1]}</span>
            <small>
              {r.method} · {r.title}
            </small>
          </button>
          <a href={r.tables[0]} target="_blank" rel="noreferrer">
            {t('entry.raw')} <ArrowUpRight size={14} />
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function Sources({id}) {
  const t = useT();
  const lang = useStore(s => s.lang);
  const record = publications.find(r => r.id === id);
  if (!record)
    return (
      <section className="focus">
        <p role="alert">{t('sources.none')}</p>
        <ReadingLinks />
      </section>
    );
  return (
    <section className="focus">
      <p className="focus-kind">{t('entry.checked')}</p>
      <h2 className="focus-title">{record.label[lang === 'zh' ? 0 : 1]}</h2>
      <p>
        {record.title} · {record.method}
      </p>
      <p className="learning-note">{record.finding[lang === 'zh' ? 0 : 1]}</p>
      <div className="focus-actions">
        {record.tables.map((href, i) => (
          <a className="btn btn-primary" key={href} target="_blank" rel="noreferrer" href={href}>
            {t('entry.raw')} {i + 1} <ArrowUpRight size={14} />
          </a>
        ))}
        <a className="btn" href={'https://doi.org/' + record.doi} target="_blank" rel="noreferrer">
          {t('sources.read')}
        </a>
      </div>
      <div className="reading-row">
        <ReadingButton item={'e:' + id} />
        <SaveItem item={'e:' + id} label={record.title} />
      </div>
      <h3 className="section-title">{t('sources.mni')}</h3>
      <dl className="reported-locations">
        {record.reported.map(([label, ...xyz]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{formatPoint(xyz)} mm</dd>
          </div>
        ))}
      </dl>
      <p className="notice">{t('entry.shape')}</p>
      {record.context && (
        <div className="source-context">
          <button
            className="text-action"
            onClick={() => {
              addAtlasLayer('dk');
              focusRegion('dk', record.context[2], {tab: 'notes'});
            }}
          >
            {t('sources.context', {name: record.context[lang === 'zh' ? 0 : 1]})}
          </button>
          <p className="muted">{t('sources.contextNote')}</p>
        </div>
      )}
      <p className="paper-links">
        <a href={recordUrl(record, lang)} target="_blank" rel="noreferrer">
          {t('entry.results')} · 2026-10-30.1 ↗
        </a>
      </p>
      <Notebook key={id} paper={{title: record.title + ' · ' + record.label[1], doi: record.doi}} />
      <h3 className="section-title">{t('sources.other')}</h3>
      <ReadingLinks records={publications.filter(r => r !== record)} />
    </section>
  );
}
