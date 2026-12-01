import React, {lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {hasResultParameter} from './lib/public-result-parameter.js';
import './styles.css';
import './styles/workspace-chrome.css';

const isPublicResult = hasResultParameter(window.location.search);
const Entry = isPublicResult
  ? lazy(() => import('./components/PublicResultEntry.jsx'))
  : lazy(() => import('./App.jsx'));

const en = new URLSearchParams(window.location.search.slice(0,512)).get('lang') === 'en';
document.documentElement.lang = en ? 'en' : 'zh-CN';
const loading = isPublicResult
  ? (en ? 'Opening research result…' : '正在打开研究结果…')
  : (en ? 'Opening workspace…' : '正在打开工作区…');

class StartupBoundary extends React.Component {
  state = {failed:false};
  static getDerivedStateFromError() {return {failed:true};}
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="startup-state" role="alert">
      <h1>{isPublicResult
        ? (en ? 'Research result could not load' : '研究结果未能载入')
        : (en ? 'Workspace could not load' : '工作区未能载入')}</h1>
      <button onClick={()=>window.location.reload()}>{en ? 'Reload' : '重新载入'}</button>
      <a href={import.meta.env.BASE_URL+(en?'results/index.en.html':'results/')}>{en?'Public research results':'查看公开研究结果'}</a>
    </main>;
  }
}

createRoot(document.getElementById('root')).render(
  <StartupBoundary>
    <Suspense fallback={<main className="startup-state"><strong>NeuroAtlas</strong><p role="status">{loading}</p></main>}>
      <Entry/>
    </Suspense>
  </StartupBoundary>
);
