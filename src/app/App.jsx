import {useEffect} from 'react';
import {focusAt, getState, setFocus, setState, useStore, neededAtlases, viewState} from './store.js';
import {checkView} from './url.js';
import {regionName, translate, useT} from './i18n.js';
import {useMediaQuery} from './hooks.js';
import {themeOf} from './theme.js';
import {atOpening, afterGeometry} from '../data/firstView.js';
import {loadAtlas, loadRegistry, onAtlasLoaded} from '../data/registry.js';
import TopBar from '../panels/TopBar.jsx';
import LayerPanel, {PinsPanel} from '../panels/LayerPanel.jsx';
import RegionList from '../panels/RegionList.jsx';
import Inspector from '../panels/Inspector.jsx';
import AtlasLibrary, {Dialog} from '../panels/AtlasLibrary.jsx';
import ConceptBrowser from '../panels/ConceptBrowser.jsx';
import {restoreConcept} from './conceptNavigation.js';
import {observeRecovery} from './recovery.js';
import {Report} from '../panels/Report.jsx';
import {StudyHub} from '../panels/StudyHub.jsx';
import Guide from '../panels/Guide.jsx';
import ScopeDialog from '../panels/Scope.jsx';
import ProjectDialog from '../panels/ProjectDialog.jsx';
import ImportDialog from '../panels/ImportDialog.jsx';
import About from '../panels/About.jsx';
import Stage from '../stage/Stage.jsx';

onAtlasLoaded(id =>
  setState(state => ({
    atlasTick: state.atlasTick + 1,
    failedAtlases: state.failedAtlases.includes(id) ? state.failedAtlases.filter(x => x !== id) : state.failedAtlases,
  })),
);

const whenIdle = callback =>
  window.requestIdleCallback ? window.requestIdleCallback(callback, {timeout: 2500}) : setTimeout(callback, 600);

let booted = false;
function boot() {
  if (booted) return;
  booted = true;
  loadRegistry()
    .then(async registry => {
      const unavailableView = checkView(getState(), registry);
      setState({...(unavailableView ? viewState({unavailableView}) : {}), registry});
      restoreConcept(registry);
      const {activeAtlas} = getState();
      await Promise.all(neededAtlases(getState()).map(loadAtlas));
      if (!getState().focus && !unavailableView) {
        // A first visit opens on the hand area of the left motor strip.
        const start =
          location.hash.length > 1
            ? null
            : registry.byId.get('dk')?.regions.find(region => region.src === 'precentral' && region.hemi === 'L');
        if (start && activeAtlas === 'dk')
          setState({cursor: start.c, focus: {type: 'region', atlasId: 'dk', regionId: start.id}});
        else setFocus(focusAt(getState().cursor), {push: false});
      }

      setState({bootReady: true});
    })
    .catch(error => setState({bootError: String(error?.message || error)}));
}

let warmed = 0;
function warmLibrary(registry, full) {
  const level = full ? 2 : 1;
  if (level <= warmed) return;
  warmed = level;
  const run = async () => {
    // Keep the visible comparisons and teaching references ready. For the
    // initial coordinate other labels are exact lookups from the build.
    const queue = registry.atlases.filter(a => !a.custom && (full || ['ho-cort', 'ho-sub', 'aal3'].includes(a.id)));
    async function loadNext() {
      while (queue.length) {
        const {id} = queue.shift();
        try {
          await loadAtlas(id);
        } catch {
          setState(s => ({failedAtlases: [...new Set([...s.failedAtlases, id])]}));
        }
      }
    }
    await Promise.all(Array.from({length: 4}, loadNext));
    setState(full ? {libraryReady: true} : {openingReady: true});
  };
  if (full) whenIdle(run);
  else afterGeometry(() => whenIdle(run));
}

/** What is selected, in a few words, for the narrow-screen tab that opens the inspector. */
function useFocusLabel() {
  const focus = useStore(state => state.focus);
  const registry = useStore(state => state.registry);
  const lang = useStore(state => state.lang);
  if (!focus || !registry) return '';
  if (focus.type === 'region') {
    const region = registry.byId.get(focus.atlasId)?.byId.get(focus.regionId);
    return region ? regionName(region, lang) : '';
  }
  if (focus.type === 'sphere') return translate(lang, 'focus.sphere.title', {r: focus.radius});
  if (focus.type === 'term') return focus.term;
  if (focus.type === 'sources') return translate(lang, 'entry.titleResults');
  if (focus.type === 'compare') return translate(lang, 'compare.result');
  if (focus.type === 'studies') return translate(lang, 'learn.papers');
  if (focus.type === 'paper') return `PMID ${focus.study}`;
  return '';
}

function Toast() {
  const toast = useStore(state => state.toast);
  const lang = useStore(state => state.lang);
  if (!toast) return null;
  return (
    <div className="toast" role="status">
      {translate(lang, `toast.${toast.message}`)}
    </div>
  );
}

function MissingView({reason}) {
  const t = useT();
  const start = () => {
    setState({unavailableView: null});
    const dk = getState()
      .registry.byId.get('dk')
      .regions.find(r => r.src === 'precentral' && r.hemi === 'L');
    if (dk) {
      setState({cursor: dk.c});
      setFocus({type: 'region', atlasId: 'dk', regionId: dk.id});
    }
  };
  return (
    <Dialog title={t('share.missing')} onClose={start}>
      <p>{t(reason === 'local' ? 'share.needFiles' : 'share.invalid')}</p>
      <div className="focus-actions">
        <button className="btn btn-primary" onClick={() => setState({panel: 'project'})}>
          {t('project.open')}
        </button>
        <button className="btn" onClick={start}>
          {t('share.start')}
        </button>
      </div>
    </Dialog>
  );
}

export default function App() {
  const t = useT();
  const registry = useStore(state => state.registry);
  const bootError = useStore(state => state.bootError);
  const theme = useStore(state => state.theme);
  const lang = useStore(state => state.lang);
  const panel = useStore(state => state.panel);
  const needsFullLibrary = useStore(
    s => s.requestLibrary || !atOpening(s.cursor) || s.tab === 'overlap' || s.focus?.type !== 'region',
  );
  const sheet = useStore(state => state.sheet);
  const narrow = useMediaQuery('(max-width: 940px)');
  useEffect(() => {
    if (!narrow && sheet) setState({sheet: null});
  }, [narrow, sheet]);
  const focusLabel = useFocusLabel();
  const ready = useStore(s => s.bootReady);
  useEffect(() => {
    if (ready && (!narrow || sheet === 'inspect' || panel === 'library')) warmLibrary(registry, needsFullLibrary);
  }, [ready, narrow, sheet, panel, registry, needsFullLibrary]);
  const viewEpoch = useStore(s => s.viewEpoch);
  const projectEpoch = useStore(s => s.projectEpoch);
  const unavailable = useStore(s => s.unavailableView);

  useEffect(boot, []);
  useEffect(observeRecovery, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeOf(theme).meta);
    // A hundred small subsets with unicode ranges; kept out of the first stylesheet.
    if (lang === 'zh')
      afterGeometry(() =>
        import('@fontsource/noto-serif-sc/600.css').catch(() => {
          /* local fallback fonts remain usable */
        }),
      );
    document.title = lang === 'zh' ? 'NeuroAtlas · 脑图谱与研究证据' : 'NeuroAtlas · Brain atlases and evidence';
  }, [theme, lang]);

  if (bootError) {
    return (
      <main className="boot" role="alert">
        <h1>NeuroAtlas</h1>
        <p>{t('app.failed')}</p>
        <button className="btn btn-primary" onClick={() => location.reload()}>
          {t('app.reload')}
        </button>
      </main>
    );
  }
  if (!registry) {
    return (
      <main className="boot">
        <h1>NeuroAtlas</h1>
        <p role="status">{t('app.loading')}</p>
      </main>
    );
  }

  return (
    <div className={`app${narrow ? ' is-narrow' : ''}`} data-sheet={sheet || 'none'}>
      <TopBar />
      <aside inert={narrow && sheet !== 'layers'} className="side side-left" aria-label={t('layers.title')}>
        <LayerPanel />
        <PinsPanel />
        <RegionList />
      </aside>
      <main className="stage">
        <Stage key={projectEpoch} />
      </main>
      <aside inert={narrow && sheet !== 'inspect'} className="side side-right" aria-label={t('sheet.inspect')}>
        <Inspector key={viewEpoch} />
      </aside>
      {narrow && (
        <nav className="sheet-tabs">
          <button
            aria-pressed={sheet === 'layers'}
            onClick={() => setState({sheet: sheet === 'layers' ? null : 'layers'})}
          >
            {t('sheet.layers')}
          </button>
          <button
            aria-pressed={sheet === 'inspect'}
            onClick={() => setState({sheet: sheet === 'inspect' ? null : 'inspect'})}
          >
            <span>{t('sheet.inspect')}</span>
            {focusLabel && <b>{focusLabel}</b>}
          </button>
        </nav>
      )}
      {panel === 'report' && <Report />}
      {panel === 'library' && <AtlasLibrary />}
      {panel === 'concept' && <ConceptBrowser />}
      {panel === 'learn' && <StudyHub />}
      {panel === 'guide' && <Guide />}
      {panel === 'scope' && <ScopeDialog />}
      {panel === 'project' && <ProjectDialog />}
      {panel === 'import' && <ImportDialog />}
      {panel === 'about' && <About />}
      {unavailable && !panel && <MissingView reason={unavailable} />}
      <Toast />
    </div>
  );
}
