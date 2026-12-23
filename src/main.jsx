import {Component, StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
// Interface: Alegreya Sans. Names and titles: Spectral (Production Type, Paris).
// Chinese titles use Noto Serif SC, which App loads only when the page is in Chinese.
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/spectral/latin-400.css';
import '@fontsource/spectral/latin-400-italic.css';
import '@fontsource/spectral/latin-500.css';
import '@fontsource/spectral/latin-500-italic.css';
import '@fontsource/spectral/latin-600.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import './styles/stage.css';
import './styles/panels.css';
import './styles/learning.css';
import './styles/concepts.css';
import {getState} from './app/store.js';
import {firstShells} from './data/firstView.js';
import App from './app/App.jsx';

const zh = /^zh/i.test(navigator.language || '');

/** Last resort: say what happened and offer the one thing that helps. */
class Failsafe extends Component {
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="boot" role="alert">
        <h1>NeuroAtlas</h1>
        <p>
          {zh
            ? '页面出了一个错误，当前视图无法继续显示。重新载入会回到链接所记录的视图。'
            : 'Something broke and this view cannot continue. Reloading returns you to the view saved in the link.'}
        </p>
        <button className="btn btn-primary" onClick={() => location.reload()}>
          {zh ? '重新载入' : 'Reload'}
        </button>
      </main>
    );
  }
}

// Keep old published links and complete 4.x projects in their original reader.
const params = new URLSearchParams(location.search);
const legacy =
  ['result', 'region', 'atlas', 'workspace', 'paper'].some(key => params.has(key)) ||
  new URLSearchParams(location.hash.slice(1)).has('view');
if (legacy) {
  location.replace(import.meta.env.BASE_URL + 'classic/' + location.search + location.hash);
} else {
  if (getState().layout !== 'slices') {
    firstShells().catch(() => {});
    import('./stage/Brain3D.jsx').catch(() => {});
  }
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <Failsafe>
        <App />
      </Failsafe>
    </StrictMode>,
  );
}
