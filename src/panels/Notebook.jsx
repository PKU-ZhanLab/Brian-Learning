import {useState} from 'react';
import {NotebookPen, X} from 'lucide-react';
import {setState, useStore} from '../app/store.js';
import {useT} from '../app/i18n.js';
import {focusKey} from '../engine/roi.js';
import {saveBlob} from '../engine/export.js';

export function EntryList({itemKey, onEdit}) {
  const t = useT();
  const evidence = useStore(s => s.evidence);
  const [confirm, setConfirm] = useState(null);
  return evidence.map((item, i) =>
    itemKey && item.key !== itemKey ? null : (
      <article key={i} className="entry">
        <b>{item.title}</b>
        <p>
          {item.method} · {item.location}
        </p>
        <p>{item.finding}</p>
        <small>
          {item.source} · {item.key}
        </small>
        <div className="focus-actions">
          {onEdit && (
            <button type="button" className="btn" onClick={() => onEdit(i, item)}>
              {t('entry.edit')}
            </button>
          )}
          {confirm === i ? (
            <>
              <button className="btn" onClick={() => setConfirm(null)}>
                {t('project.cancel')}
              </button>
              <button
                className="btn"
                onClick={() => {
                  setState({evidence: evidence.filter((_, n) => n !== i)});
                  setConfirm(null);
                }}
              >
                {t('entry.confirm')}
              </button>
            </>
          ) : (
            <button type="button" className="icon-btn" aria-label={t('entry.remove')} onClick={() => setConfirm(i)}>
              <X size={16} />
            </button>
          )}
        </div>
      </article>
    ),
  );
}

export function ProjectEntries() {
  const t = useT();
  const {evidence, notes} = useStore(s => s);
  const count = evidence.length + Object.keys(notes).length;
  if (!count) return null;
  const download = () =>
    saveBlob(
      new Blob([JSON.stringify({schema: 'neuroatlas-notes/1', notes, evidence}, null, 2)], {type: 'application/json'}),
      'neuroatlas-notes.json',
    );
  return (
    <details className="disclosure">
      <summary>
        {t('project.notes')} ({count})
      </summary>
      {Object.entries(notes).map(([key, value]) => (
        <p key={key}>
          <b>{key}</b> · {value}
        </p>
      ))}
      <EntryList />
      <div className="focus-actions">
        <button className="btn" onClick={download}>
          {t('entry.export')}
        </button>
      </div>
    </details>
  );
}

export default function Notebook({paper}) {
  const t = useT();
  const focus = useStore(s => s.focus);
  const key = focusKey(focus);
  const notes = useStore(s => s.notes);
  const evidence = useStore(s => s.evidence);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(null);
  const create = () => {
    setEditing(null);
    setDraft({
      key,
      title: paper?.title || '',
      source: paper?.doi || (paper ? 'PMID ' + paper.pmid : ''),
      method: '',
      location: '',
      finding: '',
    });
  };
  const save = event => {
    event.preventDefault();
    if (!Object.values(draft).every(v => v.trim())) return;
    const items = [...evidence];
    if (editing === null) items.push(draft);
    else items[editing] = draft;
    setState({evidence: items});
    setDraft(null);
  };
  const note = notes[key] || '';
  const setNote = text => {
    const next = {...notes};
    if (text.trim()) next[key] = text;
    else delete next[key];
    setState({notes: next});
  };
  return (
    <details className="disclosure notebook">
      <summary>
        <NotebookPen size={14} /> {t('project.note')}
        {note && ' •'}
      </summary>
      <textarea
        className="field"
        aria-label={t('project.note')}
        rows="3"
        maxLength={20000}
        placeholder={t('project.noteHelp')}
        value={note}
        onChange={e => setNote(e.target.value)}
      />
      <small>{t('project.noteSave')}</small>
      <EntryList
        itemKey={key}
        onEdit={(i, item) => {
          setEditing(i);
          setDraft(item);
        }}
      />
      {draft ? (
        <form className="entry-form" onSubmit={save}>
          {['title', 'source', 'method', 'location', 'finding'].map(field => {
            const Input = field === 'finding' ? 'textarea' : 'input';
            return (
              <label key={field}>
                {t('entry.' + field)}
                <Input
                  required
                  className="field"
                  value={draft[field]}
                  maxLength={field === 'finding' ? 8000 : 1200}
                  onChange={e => setDraft({...draft, [field]: e.target.value})}
                />
              </label>
            );
          })}
          <div className="focus-actions">
            <button className="btn" type="button" onClick={() => setDraft(null)}>
              {t('project.cancel')}
            </button>
            <button className="btn btn-primary" disabled={!Object.values(draft).every(v => v.trim())}>
              {t('entry.update')}
            </button>
          </div>
        </form>
      ) : (
        <div className="focus-actions">
          <button className="btn" disabled={evidence.length >= 2000} onClick={create}>
            {t('entry.record')}
          </button>
        </div>
      )}
    </details>
  );
}
