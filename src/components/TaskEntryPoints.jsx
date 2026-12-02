import React, {useEffect, useId, useRef, useState} from 'react';
import {ChevronDown, Crosshair, FileInput, FlaskConical, ListChecks, Search, BookOpen} from 'lucide-react';
import {taskEntryUI} from '../i18n/ui.js';
import './TaskEntryPoints.css';

export default function TaskEntryPoints({language='zh',onCoordinates,onSearch,onImport,onPapers,onExample}) {
  const t = taskEntryUI[language === 'en' ? 'en' : 'zh'];
  const [open, setOpen] = useState(false);
  const [showExample, setShowExample] = useState(true);
  const host = useRef(null);
  const trigger = useRef(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event) {
      if (!host.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismissOutside, true);
    return () => document.removeEventListener('pointerdown', dismissOutside, true);
  }, [open]);

  function close() {
    trigger.current?.focus({preventScroll:true});
    setOpen(false);
  }

  function run(action) {
    close();
    action?.();
  }

  return <nav ref={host} className="task-launcher" aria-label={t.tasks}
    onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);}}
    onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }}>
    <button type="button" className="task-launcher-trigger" ref={trigger} aria-label={t.tasks}
      aria-expanded={open} aria-controls={listId} onClick={() => setOpen(value => !value)}>
      <ListChecks size={16} aria-hidden="true"/><span className="action-full">{t.tasks}</span>
      <span className="action-short" aria-hidden="true">{language==='en'?'Tasks':'任务'}</span><ChevronDown size={14} aria-hidden="true"/>
    </button>
    <div className="task-launcher-list" id={listId} hidden={!open}>
      <button type="button" onClick={() => run(onCoordinates)}><Crosshair aria-hidden="true"/>{t.coordinates}</button>
      <button type="button" onClick={() => run(onSearch)}><Search aria-hidden="true"/>{t.search}</button>
      <button type="button" onClick={() => run(onImport)}><FileInput aria-hidden="true"/>{t.import}</button>
      <button type="button" onClick={() => run(onPapers)}><BookOpen aria-hidden="true"/>{t.papers}</button>
      {showExample && <div className="task-launcher-example">
        <button type="button" onClick={() => run(onExample)}><FlaskConical aria-hidden="true"/>{t.example}</button>
        <button type="button" onClick={() => run(() => setShowExample(false))}>{t.skip}</button>
      </div>}
    </div>
  </nav>;
}
