import {Bookmark, BookOpen, Columns2} from 'lucide-react';
import {toast, setState, useStore} from '../app/store.js';
import {openLearning} from '../app/learning.js';
import {changeReading} from '../engine/reading.js';

export function SaveItem({item, label}) {
  const bookmarks = useStore(s => s.bookmarks),
    zh = useStore(s => s.lang) === 'zh';
  const saved = bookmarks.includes(item);
  const text = saved ? (zh ? '取消收藏' : 'Remove bookmark') : zh ? '收藏' : 'Bookmark';
  return (
    <button
      type="button"
      className="icon-btn bookmark"
      aria-label={text + ' ' + label}
      title={text}
      aria-pressed={saved}
      onClick={() => {
        if (!saved && bookmarks.length >= 2000) return toast('shelf-full');
        setState({bookmarks: saved ? bookmarks.filter(k => k !== item) : [...bookmarks, item]});
        toast(saved ? 'shelf-remove' : 'shelf-add');
      }}
    >
      <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}

export function ReadingButton({item, compact = false}) {
  const reading = useStore(s => s.reading),
    zh = useStore(s => s.lang) === 'zh';
  const added = reading.includes(item);
  return (
    <div className="desk-actions">
      <button
        className="btn btn-quiet"
        aria-pressed={added}
        onClick={() => {
          const next = changeReading(reading, item);
          if (next === reading) {
            toast('read-full');
            if (!compact) openLearning('papers');
            return;
          }
          setState({reading: next});
        }}
      >
        <Columns2 size={14} />
        {added ? (zh ? '移出对照' : 'Remove from comparison') : zh ? '加入论文对照' : 'Compare paper'}
      </button>
      {!compact && !!reading.length && (
        <button className="text-action" onClick={() => openLearning('papers')}>
          <BookOpen size={14} />
          {zh ? '查看对照' : 'View comparison'} ({reading.length})
        </button>
      )}
    </div>
  );
}
