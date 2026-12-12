import {useState} from 'react';
import {ArrowLeft, ArrowRight, Check, RotateCcw, BookOpen, LocateFixed, X} from 'lucide-react';
import {getState, useStore} from '../app/store.js';
import {lessons, lessonById, stepCount} from '../data/lessons.js';
import {goLesson, leaveLesson, grade, recordProgress, readProgress, pickText, openLearning} from '../app/learning.js';
import {regionName} from '../app/i18n.js';

function useProgress() {
  const [initial] = useState(readProgress);
  return useStore(s => s.learningProgress) || initial;
}
export function Courses() {
  const lang = useStore(s => s.lang),
    zh = lang === 'zh',
    p = useProgress();
  const temp = useStore(s => s.temporaryLearning);
  const [clear, confirm] = useState(false);
  const [review, filter] = useState(false);
  const queue = lessons.filter(c => p[c.id]?.wrong != null || (p[c.id]?.done && p[c.id]?.due <= Date.now()));
  const done = lessons.filter(c => p[c.id]?.done).length;
  return (
    <div className="courses">
      <div className="lesson-overview">
        <div>
          <h3>{zh ? '从位置到证据' : 'From location to evidence'}</h3>
          <p>
            {zh
              ? '每章三步探索，一次定位，一道选择题。'
              : 'Three guided steps, one location task and one question per chapter.'}
          </p>
        </div>
        <div className="lesson-count">
          <b>{done}</b> / {lessons.length}
          <progress max={lessons.length} value={done} aria-label={zh ? '完成章节' : 'Completed chapters'} />
        </div>
      </div>
      {!!queue.length && (
        <button className="text-action review-filter" aria-pressed={review} onClick={() => filter(!review)}>
          <RotateCcw size={15} />
          {review ? (zh ? '全部章节' : 'All chapters') : zh ? '复习错题与到期章节' : 'Review missed and due items'} (
          {queue.length})
        </button>
      )}
      <ol className="chapter-list">
        {lessons.map((c, i) => {
          const r = p[c.id],
            due = queue.includes(c);
          if (review && queue.length && !due) return null;
          const start = r?.wrong ?? (r?.done && !r?.active ? (due ? c.steps.length : 0) : r?.step || 0);
          const action =
            r?.wrong != null
              ? zh
                ? '再练一次'
                : 'Retry'
              : r?.done && !r?.active
                ? due
                  ? zh
                    ? '复习'
                    : 'Review'
                  : zh
                    ? '重学'
                    : 'Repeat'
                : r?.step
                  ? zh
                    ? '继续'
                    : 'Resume'
                  : zh
                    ? '开始'
                    : 'Start';
          return (
            <li key={c.id}>
              <button onClick={() => goLesson(c, start)}>
                <span className="chapter-number">{r?.done ? <Check size={20} /> : '0' + (i + 1)}</span>
                <span>
                  <small>{pickText(c.topic, lang)}</small>
                  <b>{pickText(c.title, lang)}</b>
                  {r?.done && !due && (
                    <small>
                      {zh ? '下次复习 ' : 'Review on '}
                      {new Date(r.due).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US')}
                    </small>
                  )}
                </span>
                <span className="chapter-link">
                  {action} <ArrowRight size={15} />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="learning-foot">
        <p>
          {temp
            ? zh
              ? '无法写入本机，进度仅保留在本次会话。'
              : 'Progress is only available in this session.'
            : zh
              ? '进度只保存在此浏览器。'
              : 'Progress stays in this browser.'}
        </p>
        {!!Object.keys(p).length &&
          (clear ? (
            <>
              <button className="btn" onClick={() => confirm(false)}>
                {zh ? '取消' : 'Cancel'}
              </button>
              <button
                className="btn"
                onClick={() => {
                  recordProgress(null);
                  confirm(false);
                  filter(false);
                }}
              >
                {zh ? '确认清除进度' : 'Confirm reset'}
              </button>
            </>
          ) : (
            <button className="text-action" onClick={() => confirm(true)}>
              {zh ? '清除进度' : 'Reset progress'}
            </button>
          ))}
      </div>
    </div>
  );
}
export function LearningBar() {
  const lesson = useStore(s => s.lesson);
  const focus = useStore(s => s.focus);
  if (!lesson) return null;
  const choice =
    lesson.step === lessonById(lesson.id).steps.length ? [focus?.type, focus?.atlasId, focus?.regionId].join(':') : '';
  return <Task key={lesson.id + ':' + lesson.step + ':' + choice} lesson={lesson} />;
}
function Task({lesson}) {
  const lang = useStore(s => s.lang),
    zh = lang === 'zh',
    focus = useStore(s => s.focus),
    registry = useStore(s => s.registry);
  const c = lessonById(lesson.id),
    index = lesson.step,
    target = c.steps[index],
    last = index === stepCount(c) - 1;
  const [answer, setAnswer] = useState(null),
    p = useProgress();
  const caption = pickText(c.title, lang);
  const name = focus?.type === 'region' ? registry.byId.get(focus.atlasId)?.byId.get(focus.regionId) : null;
  const evaluate = (ok, choice) => {
    const old = (getState().learningProgress || p)[c.id];
    const data = !last && ok ? {step: index + 1, wrong: null} : grade(old, index, ok);
    recordProgress(c, {...data, ...(ok && last && data.wrong === null ? {done: true, active: false} : {})});
    setAnswer({ok, choice});
  };
  const exit = () => leaveLesson(false);
  const missed = p[c.id]?.wrong;
  const phrase = target ? pickText(target.text, lang) : last ? pickText(c.question, lang) : pickText(c.pick.hint, lang);
  return (
    <section className="lesson-task" aria-label={zh ? '课程步骤' : 'Lesson step'}>
      <div className="lesson-top">
        <button onClick={() => openLearning()}>
          <BookOpen size={15} />
          {caption}
        </button>
        <span>
          {index + 1} / {stepCount(c)}
        </span>
        <button
          className="icon-btn"
          onClick={exit}
          aria-label={zh ? '结束学习并恢复视图' : 'Exit lesson and restore view'}
        >
          <X size={16} />
        </button>
      </div>
      <p className="prompt" aria-live="polite">
        {phrase}
      </p>
      {last ? (
        <div className="question-answers">
          {c.answers.map((a, i) => (
            <button
              key={i}
              disabled={answer?.ok}
              className={answer?.choice === i ? (answer.ok ? 'correct' : 'wrong') : ''}
              onClick={() => evaluate(i === c.right, i)}
            >
              {pickText(a, lang)}
            </button>
          ))}
        </div>
      ) : (
        !target && (
          <p className="task-help">
            {zh ? '可在大脑、切片或区域列表选择。当前选择为 ' : 'Use the brain, slices or list. Current selection is '}
            {name ? regionName(name, lang) : '—'}
          </p>
        )
      )}
      {answer && (
        <p role="status" className={answer.ok ? 'correct' : 'wrong'}>
          {answer.ok ? (zh ? '正确。' : 'Correct. ') : zh ? '请再试一次。' : 'Try again. '}
          {last
            ? pickText(c.why, lang)
            : answer.ok
              ? zh
                ? '已定位目标结构。'
                : 'You found the structure.'
              : zh
                ? '核对侧别和当前图谱，也可以在区域列表中搜索。'
                : 'Check the hemisphere and atlas or search the region list.'}
        </p>
      )}
      <div className="lesson-nav">
        <button className="btn" disabled={!index} onClick={() => goLesson(c, index - 1)}>
          <ArrowLeft size={14} />
          {zh ? '上一步' : 'Back'}
        </button>
        {!last && (
          <button className="btn btn-quiet" onClick={() => goLesson(c, index)}>
            <LocateFixed size={14} />
            {target ? (zh ? '重看' : 'Show again') : zh ? '重新定位' : 'Reset'}
          </button>
        )}
        {last ? (
          answer?.ok && (
            <button
              className="btn btn-primary"
              onClick={() => (missed != null ? goLesson(c, missed) : leaveLesson(true))}
            >
              {missed != null ? (zh ? '复习错题' : 'Review missed task') : zh ? '完成本章' : 'Finish chapter'}
            </button>
          )
        ) : !target && !answer?.ok ? (
          <button
            className="btn btn-primary"
            onClick={() =>
              evaluate(
                focus?.type === 'region' && focus.atlasId === c.pick.atlasId && focus.regionId === c.pick.regionId,
                null,
              )
            }
          >
            {zh ? '核对位置' : 'Check location'}
          </button>
        ) : (
          <button className="btn btn-primary" onClick={() => goLesson(c, index + 1)}>
            {index === c.steps.length - 1 ? (zh ? '开始自测' : 'Test yourself') : zh ? '下一步' : 'Next'}
            <ArrowRight size={14} />
          </button>
        )}
      </div>
    </section>
  );
}
