import {useEffect, useRef, useState} from 'react';
import {BookmarkPlus, Download, FolderOpen, Link2, Plus, X} from 'lucide-react';
import {getState, setState, toast, useStore} from '../app/store.js';
import {encodeUrl, isPrivateView} from '../app/url.js';
import {useT} from '../app/i18n.js';
import {newProject, saveProject, openProject, saveView, openView} from '../app/project.js';
import {readProject} from '../engine/project.js';
import {saveBlob} from '../engine/export.js';
import {ProjectEntries} from './Notebook.jsx';
import {Recovery} from './Recovery.jsx';
import {Dialog} from './AtlasLibrary.jsx';

export async function shareView() {
  const state = getState();
  if (state.unavailableView || isPrivateView(state)) {
    setState({panel: 'project'});
    return;
  }
  const url = location.origin + location.pathname + encodeUrl(state);
  try {
    await navigator.clipboard.writeText(url);
    toast('copied');
  } catch {
    window.prompt(state.lang === 'zh' ? '复制链接' : 'Copy link', url);
  }
}

export default function ProjectDialog() {
  const t = useT();
  const fileRef = useRef(null);
  const controller = useRef(null);
  const [staged, setStaged] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [title, setTitle] = useState('');
  const state = useStore(s => s);
  const {projectName, views, images, dirty, unavailableView} = state;
  const restricted = isPrivateView(state);
  const close = () => {
    controller.current?.abort();
    setState({panel: null});
  };
  useEffect(() => () => controller.current?.abort(), []);
  const perform = async (action, failure = 'project.fail') => {
    const current = new AbortController();
    controller.current = current;
    setError(null);
    setBusy(true);
    try {
      await action(current.signal);
    } catch (err) {
      if (!current.signal.aborted) {
        setError(
          err.message === 'checksum'
            ? 'project.checksum'
            : err.message === 'source-mismatch'
              ? 'project.version'
              : failure,
        );
      }
    } finally {
      if (!current.signal.aborted) setBusy(false);
    }
  };
  const summary = meta =>
    t('project.summary', {
      images: (meta.images || meta.assets).length,
      views: meta.views.length,
      notes: Object.keys(meta.notes).length,
      pairs: meta.comparisons.length,
    });
  const save = () => perform(saveProject, 'project.saveError');
  return (
    <Dialog title={t('project.title')} onClose={close}>
      <div className="project-form" aria-busy={busy}>
        {error && (
          <p role="alert" className="notice">
            {t(error)}
          </p>
        )}
        {busy ? (
          <div>
            <p role="status">{t('project.busy')}</p>
            <button className="btn" onClick={close}>
              {t('project.cancel')}
            </button>
          </div>
        ) : staged ? (
          <>
            <h3>{staged === 'new' ? t('project.new') : staged.meta.name}</h3>
            {staged !== 'new' && <p>{summary(staged.meta)}</p>}
            {staged.draft && (
              <p>
                {state.lang === 'zh'
                  ? '恢复后将继续在此浏览器自动保存。'
                  : 'Autosave resumes on this device after recovery.'}
              </p>
            )}
            <p className="notice">{t('project.confirm')}</p>
            <div className="form-actions">
              <button
                className="btn"
                onClick={() => {
                  setStaged(null);
                  setError(null);
                }}
              >
                {t('project.cancel')}
              </button>
              {dirty && !unavailableView && (
                <button className="btn" onClick={save}>
                  {t('project.save')}
                </button>
              )}
              <button
                className="btn btn-primary"
                onClick={() => perform(signal => (staged === 'new' ? newProject(signal) : openProject(staged, signal)))}
              >
                {t(staged === 'new' ? 'project.fresh' : 'project.openNow')}
              </button>
            </div>
          </>
        ) : (
          <>
            {!unavailableView && (
              <>
                <label>
                  {t('project.name')} {dirty && <small>· {t('project.unsaved')}</small>}
                  <input
                    className="field"
                    type="text"
                    value={projectName}
                    maxLength={100}
                    onChange={e => setState({projectName: e.target.value})}
                  />
                </label>
                <p className="muted">{summary(state)}</p>
                {restricted && (
                  <p className="notice" role="status">
                    {t('project.private')}
                  </p>
                )}
              </>
            )}
            <input
              type="file"
              accept=".neuroatlas"
              ref={fileRef}
              hidden
              aria-label={t('project.open')}
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) perform(async () => setStaged(await readProject(file)));
              }}
            />
            <div className="focus-actions">
              {!unavailableView && (
                <button className="btn btn-primary" onClick={save}>
                  <Download size={16} />
                  {t('project.save')}
                </button>
              )}
              <button className="btn" onClick={() => fileRef.current.click()}>
                <FolderOpen size={16} />
                {t('project.open')}
              </button>
              <button className="btn" onClick={() => setStaged('new')}>
                <Plus size={16} />
                {t('project.new')}
              </button>
            </div>
            {state.lesson && (
              <p className="notice">
                {state.lang === 'zh'
                  ? '课程期间保存项目会保留进入课程前的视图。学习进度单独保存在本机。'
                  : 'During lessons the project retains your pre-lesson view. Progress stays on this device.'}
              </p>
            )}
            <Recovery stage={setStaged} perform={perform} />
            {!unavailableView && (
              <>
                <button className="text-action" onClick={() => setState({panel: 'report', exportResult: null})}>
                  {t('export.report')}
                </button>
                <p className="muted">{t('project.contains')}</p>
                {!restricted && (
                  <div className="share-line">
                    <button className="btn" onClick={shareView}>
                      <Link2 size={16} />
                      {t('bar.share')}
                    </button>
                    <small>{t('project.privacy')}</small>
                  </div>
                )}
                <h3>{t('project.views')}</h3>
                <form
                  className="view-create"
                  onSubmit={event => {
                    event.preventDefault();
                    perform(() => {
                      saveView(title);
                      setTitle('');
                    }, 'project.saveError');
                  }}
                >
                  <input
                    className="field"
                    type="text"
                    value={title}
                    maxLength={80}
                    aria-label={t('project.viewTitle')}
                    placeholder={t('project.viewTitle')}
                    onChange={e => setTitle(e.target.value)}
                  />
                  <button className="btn" disabled={!title.trim() || views.length >= 200}>
                    <BookmarkPlus size={15} />
                    {t('project.current')}
                  </button>
                </form>
                <p className="muted">{t(views.length >= 200 ? 'project.viewLimit' : 'project.viewTip')}</p>
                <ul>
                  {views.map((view, i) => (
                    <li className="record-line" key={i}>
                      <button
                        className="text-action"
                        title={t('project.openView')}
                        onClick={() => perform(signal => openView(view, signal))}
                      >
                        {view.title}
                      </button>
                      <button
                        className="icon-btn"
                        aria-label={t('project.remove') + ' ' + view.title}
                        onClick={() => setState({views: views.filter(v => v !== view)})}
                      >
                        <X size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  className="text-action"
                  onClick={() => setState({panel: 'learn', studyPage: 'mine', detail: null})}
                >
                  {t('learn.mine')} · {state.bookmarks.length} {state.lang === 'zh' ? '项收藏' : 'bookmarks'}
                </button>
                <ProjectEntries />
                {images.length > 0 && (
                  <details className="disclosure">
                    <summary>
                      {t('project.local')} ({images.length})
                    </summary>
                    {images.map(asset => (
                      <div className="record-line" key={asset.id}>
                        <div>
                          <b>{asset.name}</b>
                          <p>
                            {asset.declaration.source} · {asset.declaration.space}
                          </p>
                          <small>SHA-256 {asset.sha256}</small>
                        </div>
                        <button
                          className="icon-btn"
                          aria-label={t('project.downloadOriginal') + ' ' + asset.name}
                          onClick={() => saveBlob(asset.file, asset.name)}
                        >
                          <Download size={16} />
                        </button>
                      </div>
                    ))}
                  </details>
                )}
              </>
            )}
            <div className="reference-links">
              <a
                href={import.meta.env.BASE_URL + 'results/index' + (state.lang === 'en' ? '.en' : '') + '.html'}
                target="_blank"
                rel="noreferrer"
              >
                {t('project.release')} ↗
              </a>
              <a href={import.meta.env.BASE_URL + 'classic/?lang=' + state.lang} target="_blank" rel="noreferrer">
                {t('project.classic')} ↗
              </a>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
