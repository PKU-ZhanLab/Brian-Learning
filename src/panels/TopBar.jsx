import {useEffect, useRef, useState} from 'react';
import {ArrowLeftRight, FileUp, Info, Link2, Moon, MoreHorizontal, Sun} from 'lucide-react';
import {getState, setConvention, setLang, setState, setTheme, toast, useStore} from '../app/store.js';
import {encodeUrl} from '../app/url.js';
import {useT} from '../app/i18n.js';
import {useMediaQuery} from '../app/hooks.js';
import {importImage} from '../app/importImage.js';
import Search from './Search.jsx';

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
      if (event.type === 'keydown' ? event.key === 'Escape' : !wrapRef.current?.contains(event.target)) setOpen(false);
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
    <div className="menu-wrap" ref={wrapRef}>
      <button className="icon-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(value => !value)} title={t('bar.more')} aria-label={t('bar.more')}>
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
          <button role="menuitem" onClick={() => { setOpen(false); fileRef.current?.click(); }}>
            <FileUp size={15} strokeWidth={1.8} />
            {t('bar.import')}
          </button>
          <button role="menuitemcheckbox" aria-checked={flipped} onClick={() => { setConvention(flipped ? 'neuro' : 'radio'); setOpen(false); }}>
            <ArrowLeftRight size={15} strokeWidth={1.8} />
            {t(flipped ? 'bar.convention.neuro' : 'bar.convention.radio')}
          </button>
          {compact && (
            <>
              <button role="menuitem" onClick={() => { setTheme(theme === 'print' ? 'lightbox' : 'print'); setOpen(false); }}>
                {theme === 'print' ? <Moon size={15} strokeWidth={1.8} /> : <Sun size={15} strokeWidth={1.8} />}
                {t(theme === 'print' ? 'bar.theme.lightbox' : 'bar.theme.print')}
              </button>
              <button role="menuitem" onClick={() => { setOpen(false); onShare(); }}>
                <Link2 size={15} strokeWidth={1.8} />
                {t('bar.share')}
              </button>
            </>
          )}
          <hr />
          <button role="menuitem" onClick={() => { setOpen(false); setState({panel: 'about'}); }}>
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

  const share = async () => {
    const url = `${location.origin}${location.pathname}${encodeUrl(getState())}`;
    try {
      await navigator.clipboard.writeText(url);
      toast('copied');
    } catch {
      history.replaceState(null, '', encodeUrl(getState()));
      window.prompt(t('bar.share'), url);
    }
  };

  return (
    <header className="bar">
      <a className="brand" href={location.pathname} aria-label="NeuroAtlas">NeuroAtlas</a>
      <Search />
      <div className="bar-actions">
        <button className="btn btn-quiet bar-lang" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')} lang={lang === 'zh' ? 'en' : 'zh-CN'}>
          {t('bar.language')}
        </button>
        {!compact && <button
          className="icon-btn"
          onClick={() => setTheme(theme === 'print' ? 'lightbox' : 'print')}
          title={t(theme === 'print' ? 'bar.theme.lightbox' : 'bar.theme.print')}
          aria-label={t(theme === 'print' ? 'bar.theme.lightbox' : 'bar.theme.print')}
        >
          {theme === 'print' ? <Moon size={16} strokeWidth={1.8} /> : <Sun size={16} strokeWidth={1.8} />}
        </button>}
        {!compact && <button className="icon-btn" onClick={share} title={t('bar.share')} aria-label={t('bar.share')}>
          <Link2 size={16} strokeWidth={1.8} />
        </button>}
        <MoreMenu compact={compact} onShare={share} />
      </div>
    </header>
  );
}
