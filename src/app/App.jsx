import {useEffect} from 'react';
import {focusAt, getState, setFocus, setState, useStore} from './store.js';
import {regionName, translate, useT} from './i18n.js';
import {useMediaQuery} from './hooks.js';
import {themeOf} from './theme.js';
import {loadAtlas, loadRegistry, onAtlasLoaded} from '../data/registry.js';
import TopBar from '../panels/TopBar.jsx';
import LayerPanel, {PinsPanel} from '../panels/LayerPanel.jsx';
import RegionList from '../panels/RegionList.jsx';
import Inspector from '../panels/Inspector.jsx';
import AtlasLibrary from '../panels/AtlasLibrary.jsx';
import About from '../panels/About.jsx';
import Stage from '../stage/Stage.jsx';

onAtlasLoaded(() => setState(state => ({atlasTick: state.atlasTick + 1})));

const whenIdle = callback => (window.requestIdleCallback ? window.requestIdleCallback(callback, {timeout: 2500}) : setTimeout(callback, 600));

let booted = false;
function boot() {
  if (booted) return;
  booted = true;
  loadRegistry()
    .then(async registry => {
      const state = getState();
      const layers = state.layers.filter(layer => layer.kind !== 'atlas' || registry.byId.has(layer.atlasId));
      const firstAtlasLayer = layers.find(layer => layer.kind === 'atlas');
      const activeAtlas = registry.byId.has(state.activeAtlas) ? state.activeAtlas : firstAtlasLayer?.atlasId || 'dk';
      let focus = state.focus;
      if (focus?.type === 'region' && !registry.byId.get(focus.atlasId)?.byId.has(focus.regionId)) focus = null;
      const pins = state.pins.filter(pin => pin.type === 'sphere' || registry.byId.get(pin.atlasId)?.byId.has(pin.regionId));
      setState({registry, layers, activeAtlas, focus, pins});

      const needed = new Set([activeAtlas]);
      for (const layer of layers) if (layer.kind === 'atlas') needed.add(layer.atlasId);
      if (focus?.type === 'region') needed.add(focus.atlasId);
      for (const pin of pins) if (pin.atlasId) needed.add(pin.atlasId);
      await Promise.all([...needed].map(id => loadAtlas(id)));
      if (!getState().focus) {
        // A first visit opens on the hand area of the left motor strip.
        const start = location.hash.length > 1 ? null : registry.byId.get('dk')?.regions.find(region => region.src === 'precentral' && region.hemi === 'L');
        if (start && activeAtlas === 'dk') setState({cursor: start.c, focus: {type: 'region', atlasId: 'dk', regionId: start.id}});
        else setFocus(focusAt(getState().cursor), {push: false});
      }

      whenIdle(async () => {
        for (const atlas of registry.atlases) {
          try {
            await loadAtlas(atlas.id);
          } catch {
            /* one missing atlas must not stop the rest */
          }
        }
        setState({libraryReady: true});
      });
    })
    .catch(error => setState({bootError: String(error?.message || error)}));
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

export default function App() {
  const t = useT();
  const registry = useStore(state => state.registry);
  const bootError = useStore(state => state.bootError);
  const theme = useStore(state => state.theme);
  const lang = useStore(state => state.lang);
  const panel = useStore(state => state.panel);
  const sheet = useStore(state => state.sheet);
  const narrow = useMediaQuery('(max-width: 940px)');
  const focusLabel = useFocusLabel();

  useEffect(boot, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeOf(theme).meta);
    // A hundred small subsets with unicode ranges; kept out of the first stylesheet.
    if (lang === 'zh') import('@fontsource/noto-serif-sc/600.css');
  }, [theme, lang]);

  if (bootError) {
    return (
      <main className="boot" role="alert">
        <h1>NeuroAtlas</h1>
        <p>{t('app.failed')}</p>
        <button className="btn btn-primary" onClick={() => location.reload()}>{t('app.reload')}</button>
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
      <aside className="side side-left" aria-label={t('layers.title')}>
        <LayerPanel />
        <PinsPanel />
        <RegionList />
      </aside>
      <main className="stage">
        <Stage />
      </main>
      <aside className="side side-right" aria-label={t('sheet.inspect')}>
        <Inspector />
      </aside>
      {narrow && (
        <nav className="sheet-tabs">
          <button aria-pressed={sheet === 'layers'} onClick={() => setState({sheet: sheet === 'layers' ? null : 'layers'})}>{t('sheet.layers')}</button>
          <button aria-pressed={sheet === 'inspect'} onClick={() => setState({sheet: sheet === 'inspect' ? null : 'inspect'})}>
            {t('sheet.inspect')}
            {focusLabel && <b>{focusLabel}</b>}
          </button>
        </nav>
      )}
      {panel === 'library' && <AtlasLibrary />}
      {panel === 'about' && <About />}
      <Toast />
    </div>
  );
}
