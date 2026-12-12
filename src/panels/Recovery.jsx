import {useState} from 'react';
import {RotateCcw, Trash2, Check} from 'lucide-react';
import {useStore} from '../app/store.js';
import {loadDraft} from '../engine/drafts.js';
import {enableDraft, pauseDraft, forgetDraft, refreshDrafts} from '../app/recovery.js';

export function Recovery({stage, perform}) {
  const zh = useStore(s => s.lang) === 'zh';
  const blocked = useStore(s => s.unavailableView || !s.bootReady);
  const status = useStore(s => s.draftStatus);
  const records = useStore(s => s.drafts) || [];
  const unavailable = useStore(s => s.draftsUnavailable);
  const [trash, ask] = useState(null);
  const active = ['saved', 'saving'].includes(status?.phase);
  const date = value => new Date(value).toLocaleString(zh ? 'zh-CN' : 'en-US');
  const recoverable = records.filter(r => status?.record?.id !== r.id);
  return (
    <section className="recovery">
      {!blocked && (
        <label>
          <input
            type="checkbox"
            disabled={unavailable && !active}
            checked={active}
            onChange={e => (e.target.checked ? enableDraft() : pauseDraft())}
          />
          <span>{zh ? '在本机自动保存此项目' : 'Autosave this project on this device'}</span>
        </label>
      )}
      {!blocked && (
        <p className="tab-foot">
          {zh
            ? '开启后，影像和笔记将以未加密草稿留在此浏览器。关闭后可单独删除。'
            : 'Includes original images and notes in an unencrypted browser draft. Turn off to delete it separately.'}
        </p>
      )}
      {unavailable ? (
        <p role="alert" className="notice">
          {zh ? '浏览器存储不可用，请下载项目。' : 'Browser storage unavailable. Download your project.'}
          <button className="text-action" onClick={refreshDrafts}>
            {zh ? '重试' : 'Retry'}
          </button>
        </p>
      ) : active ? (
        <p role="status" className="draft-state">
          {status.phase === 'saved' ? (
            <>
              <Check size={14} />
              {zh ? '本机草稿已保存' : 'Draft saved on this device'} · {date(status.record.date)}
            </>
          ) : zh ? (
            '正在保存草稿…'
          ) : (
            'Saving draft…'
          )}
        </p>
      ) : status?.phase === 'conflict' ? (
        <p role="alert" className="notice">
          {zh
            ? '另一页面已更改草稿。已停止自动保存，请下载当前项目或另开草稿。'
            : 'Another tab changed this draft. Autosave stopped. Download this project or start a new draft.'}
        </p>
      ) : (
        ['failed', 'unavailable'].includes(status?.phase) && (
          <p className="notice" role="alert">
            {zh
              ? '草稿写入失败，可能空间不足。请下载完整项目。'
              : 'Draft failed. Check available storage and download the full project.'}
          </p>
        )
      )}
      {!!recoverable.length && (
        <details className="disclosure" open={!!blocked || undefined}>
          <summary>
            {zh ? '恢复本机草稿' : 'Recover a local draft'} ({recoverable.length})
          </summary>
          {recoverable.map(row => (
            <div key={row.id + ':' + row.revision} className="draft-record">
              <div>
                <b>{row.name}</b>
                <small>
                  {date(row.date)} · {row.images} {zh ? '份影像' : 'images'}
                </small>
              </div>
              {trash === row.id + ':' + row.revision ? (
                <>
                  <button className="btn" onClick={() => ask(null)}>
                    {zh ? '取消' : 'Cancel'}
                  </button>
                  <button
                    className="btn"
                    onClick={() =>
                      perform(async () => {
                        await forgetDraft(row);
                        ask(null);
                      }, 'draft.deleteError')
                    }
                  >
                    {zh ? '确认删除草稿' : 'Confirm delete'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn"
                    onClick={() =>
                      perform(async signal => {
                        const draft = await loadDraft(row);
                        signal.throwIfAborted();
                        stage(draft);
                      })
                    }
                  >
                    <RotateCcw size={14} />
                    {zh ? '恢复' : 'Recover'}
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={(zh ? '删除草稿 ' : 'Delete draft ') + row.name}
                    onClick={() => ask(row.id + ':' + row.revision)}
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
