import {Component, StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-400.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/stix-two-text/latin-400.css';
import '@fontsource/stix-two-text/latin-400-italic.css';
import '@fontsource/stix-two-text/latin-600.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import './styles/stage.css';
import './styles/panels.css';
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
        <p>{zh ? '页面出了一个错误，当前视图无法继续显示。重新载入会回到链接所记录的视图。' : 'Something broke and this view cannot continue. Reloading returns you to the view saved in the link.'}</p>
        <button className="btn btn-primary" onClick={() => location.reload()}>{zh ? '重新载入' : 'Reload'}</button>
      </main>
    );
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Failsafe>
      <App />
    </Failsafe>
  </StrictMode>,
);
