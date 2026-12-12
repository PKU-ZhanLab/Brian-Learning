import {useEffect, useRef, useState} from 'react';
import {
  ArrowLeftRight,
  Brain,
  GraduationCap,
  FileImage,
  BookOpen,
  Compass,
  Palette,
  FileUp,
  FolderOpen,
  Info,
  Link2,
  Moon,
  MoreHorizontal,
  Sun,
} from 'lucide-react';
import {getState, setConvention, setLang, setState, setTheme, useStore} from '../app/store.js';
import {shareView} from './ProjectDialog.jsx';
import {useT} from '../app/i18n.js';
import {useMediaQuery} from '../app/hooks.js';
import {importImage} from '../app/importImage.js';
import Search from './Search.jsx';

const otherTheme = theme => (theme === 'soleil' ? 'atlas' : 'soleil');

function MoreMenu({compact, onShare}) {
  const t = useT();
  const convention = useStore(state => state.convention);
  const theme = useStore(state => state.theme);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = event => {
      if (event.type === 'keydown') {
        if (event.key === 'Escape') {
          setOpen(false);
          wrapRef.current?.querySelector('[aria-haspopup]')?.focus();
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          const items = [...wrapRef.current.querySelectorAll('[role^="menuitem"]')];
          const index = items.indexOf(document.activeElement);
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? items.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          items[next]?.focus();
        }
      } else if (!wrapRef.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', close);
    };
  }, [open]);

  const flipped = convention === 'radio';
  return (
    <div
      className="menu-wrap"
      ref={wrapRef}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        className="icon-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        title={t('bar.more')}
        aria-label={t('bar.more')}
      >
        <MoreHorizontal size={17} strokeWidth={1.8} />
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".nii,.gz,application/gzip"
        hidden
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) importImage(file);
        }}
      />
      {open && (
        <div className="menu" role="menu">
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              fileRef.current?.click();
            }}
          >
            <FileUp size={15} strokeWidth={1.8} />
            {t('bar.import')}
          </button>
          <button
            role="menuitemcheckbox"
            aria-checked={flipped}
            onClick={() => {
              setConvention(flipped ? 'neuro' : 'radio');
              setOpen(false);
            }}
          >
            <ArrowLeftRight size={15} strokeWidth={1.8} />
            {t(flipped ? 'bar.convention.neuro' : 'bar.convention.radio')}
          </button>
          {compact && (
            <>
              <button
                role="menuitem"
                onClick={() => {
                  setTheme(otherTheme(theme));
                  setOpen(false);
                }}
              >
                {theme !== 'soleil' ? <Moon size={15} strokeWidth={1.8} /> : <Sun size={15} strokeWidth={1.8} />}
                {t(`bar.theme.${otherTheme(theme)}`)}
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onShare();
                }}
              >
                <Link2 size={15} strokeWidth={1.8} />
                {t('bar.share')}
              </button>
            </>
          )}
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setState({panel: 'report', exportResult: null});
            }}
          >
            <FileImage size={15} />
            {t('export.report')}
          </button>
          <button
            role="menuitem"
            onClick={() => {
              setTheme(theme === 'atlas' ? 'giverny' : 'atlas');
              setOpen(false);
            }}
          >
            <Palette size={15} />
            {t(theme === 'atlas' ? 'bar.style' : 'bar.theme.atlas')}
          </button>
          <hr />
          <a
            role="menuitem"
            href={
              import.meta.env.BASE_URL +
              'results/' +
              (document.documentElement.lang === 'en' ? 'index.en.html' : 'index.html')
            }
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
          >
            <BookOpen size={15} />
            {t('bar.library')}
          </a>
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setState({panel: 'about'});
            }}
          >
            <Info size={15} strokeWidth={1.8} />
            {t('bar.about')}
          </button>
        </div>
      )}
    </div>
  );
}

export default function TopBar() {
  const t = useT();
  const lang = useStore(state => state.lang);
  const theme = useStore(state => state.theme);
  const compact = useMediaQuery('(max-width: 640px)');

  const dirty = useStore(state => state.dirty);
  const recovery = useStore(s => s.draftStatus?.phase);
  const stored = useStore(s => s.drafts?.length || 0);
  const problem = ['failed', 'conflict', 'unavailable'].includes(recovery);
  const recoveryHint = stored > 0 && (!recovery || recovery === 'off');

  return (
    <header className="bar">
      <h1 className="site-title">
        <a
          className="brand"
          href={location.pathname}
          onClick={event => {
            if (getState().dirty) {
              event.preventDefault();
              setState({panel: 'project'});
            }
          }}
          aria-label="NeuroAtlas"
        >
          <Brain size={27} strokeWidth={1.65} />
          <span>NeuroAtlas</span>
        </a>
      </h1>
      <Search />
      <div className="bar-actions">
        <button
          className="btn btn-quiet learn-btn"
          title={t('learn.home')}
          aria-label={t('learn.title')}
          onClick={event => {
            event.currentTarget.focus();
            setState({panel: 'learn', studyPage: 'courses', detail: null});
          }}
        >
          <GraduationCap size={18} />
          <span>{t('learn.title')}</span>
        </button>
        <button
          className="btn btn-quiet guide-btn"
          onClick={() => setState({panel: 'guide'})}
          aria-label={t('bar.guide')}
          title={t('bar.guide')}
        >
          <Compass size={17} />
          {!compact && t('bar.guide')}
        </button>
        <button
          className={'btn project-trigger' + (dirty ? ' has-changes' : recoveryHint ? ' has-drafts' : '')}
          onClick={() => setState({panel: 'project'})}
          title={
            problem
              ? t('draft.stopped')
              : recoveryHint
                ? t('draft.available')
                : recovery === 'saved'
                  ? t('draft.active')
                  : t('project.title')
          }
          aria-label={t('project.title')}
        >
          <FolderOpen size={16} />
          {!compact && t('project.button')}
          {problem && (
            <span aria-hidden="true" className="draft-indicator is-problem">
              !
            </span>
          )}
          {recoveryHint && (
            <span className="draft-indicator" aria-hidden="true">
              {stored}
            </span>
          )}
        </button>
        <button
          className="btn btn-quiet bar-lang"
          onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
          lang={lang === 'zh' ? 'en' : 'zh-CN'}
        >
          {t('bar.language')}
        </button>
        {!compact && (
          <button
            className="icon-btn"
            onClick={() => setTheme(otherTheme(theme))}
            title={t(`bar.theme.${otherTheme(theme)}`)}
            aria-label={t(`bar.theme.${otherTheme(theme)}`)}
          >
            {theme !== 'soleil' ? <Moon size={16} strokeWidth={1.8} /> : <Sun size={16} strokeWidth={1.8} />}
          </button>
        )}
        {!compact && (
          <button className="icon-btn" onClick={shareView} title={t('bar.share')} aria-label={t('bar.share')}>
            <Link2 size={16} strokeWidth={1.8} />
          </button>
        )}
        <MoreMenu compact={compact} onShare={shareView} />
      </div>
    </header>
  );
}
