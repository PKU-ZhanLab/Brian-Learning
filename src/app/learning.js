import {getState, setState, setView, viewState, toast} from './store.js';
import {openView} from './project.js';
import {viewRecord} from '../engine/project.js';
import {loadAtlas} from '../data/registry.js';
import {lessons, lessonById, stepCount} from '../data/lessons.js';

const progressKey = 'neuroatlas.lessons.1';
export const pickText = (pair, lang) => pair[lang === 'zh' ? 0 : 1];
export const mobilePanel = () => (matchMedia('(max-width:940px)').matches ? 'inspect' : null);
export const openLearning = (studyPage = 'courses', detail = null) => setState({panel: 'learn', studyPage, detail});

export function readProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(progressKey) || '{}');
    const result = {};
    for (const c of lessons) {
      const r = raw[c.id];
      if (r && Number.isInteger(r.step) && r.step >= 0 && r.step < stepCount(c))
        result[c.id] = {
          step: r.step,
          done: !!r.done,
          misses: Number(r.misses) || 0,
          due: Number(r.due) || 0,
          run: Number(r.run) || 0,
          wrong: [c.steps.length, c.steps.length + 1].includes(r.wrong) ? r.wrong : null,
          active: r.active === true,
        };
    }
    return result;
  } catch {
    return {};
  }
}
export function recordProgress(c, patch) {
  const old = getState().temporaryLearning ? getState().learningProgress || {} : readProgress();
  const data = c ? {...old, [c.id]: {...old[c.id], ...patch}} : {};
  let temporary = false;
  try {
    if (c) localStorage.setItem(progressKey, JSON.stringify(data));
    else localStorage.removeItem(progressKey);
  } catch {
    temporary = true;
  }
  setState({learningProgress: data, temporaryLearning: temporary});
}
export function grade(old = {}, step, ok, now = Date.now()) {
  if (!ok) return {step, wrong: step, misses: (old.misses || 0) + 1, run: 0, due: now};
  const run = (old.run || 0) + 1;
  // Only a successful final review completes a chapter. Keep a missed
  // localization step due until the learner has actually found it.
  if (old.wrong != null && old.wrong < step) return {step: old.wrong};
  return {step, wrong: null, run, due: now + [1, 3, 7, 14, 30][Math.min(run - 1, 4)] * 86400000};
}

let transition = 0;
export async function locate(atlasId, regionId, {tab = 'notes', course = null, replace = false} = {}) {
  const request = ++transition;
  const {projectEpoch, panel} = getState();
  try {
    const atlas = await loadAtlas(atlasId);
    if (request !== transition || getState().projectEpoch !== projectEpoch || getState().panel !== panel) return;
    const region = atlas.byId.get(regionId);
    if (!region) throw Error('unavailable');
    const focus = {type: 'region', atlasId, regionId};
    const layer = {id: 'atlas:' + atlasId, kind: 'atlas', atlasId, visible: true, mode: 'fill', opacity: 0.82};
    const prev = getState();
    const layers = replace ? [layer] : [...prev.layers.filter(l => l.id !== layer.id), layer];
    const view = {layers, activeAtlas: atlasId, focus, tab, cursor: region.c, fly: {point: region.c}, glass: null};
    setView({
      ...(replace ? viewState(view) : view),
      panel: null,
      sheet: mobilePanel(),
      lesson: course || prev.lesson || null,
    });
    if (course) recordProgress(lessonById(course.id), {step: course.step, active: true});
  } catch {
    toast('load-failed');
  }
}
export async function goLesson(c, step = 0) {
  const prev = getState();
  const origin = prev.lesson?.origin || viewRecord(prev);
  const course = {id: c.id, step, origin};
  const target = c.steps[step];
  const isTask = step === c.steps.length;
  if (target?.source) {
    ++transition;
    setView({
      ...viewState({focus: {type: 'sources', id: target.source}}),
      lesson: course,
      panel: null,
      sheet: mobilePanel(),
    });
    recordProgress(c, {step, active: true});
    return;
  }
  if (target) return locate(target.atlasId, target.regionId, {tab: target.tab, course, replace: true});
  if (isTask) {
    const atlas = prev.registry.byId.get(c.pick.atlasId);
    const start = atlas.regions.find(r => r.id !== c.pick.regionId && r.hemi !== 'R') || atlas.regions[0];
    return locate(c.pick.atlasId, start.id, {tab: 'notes', course, replace: true});
  }
  // On a resumed knowledge check, still show the anatomy behind the question.
  return locate(c.pick.atlasId, c.pick.regionId, {tab: 'notes', course, replace: true});
}
export async function leaveLesson(returnToHub = false) {
  const {lesson} = getState();
  ++transition;
  if (!lesson) return;
  try {
    await openView(lesson.origin);
    setState({lesson: null, ...(returnToHub ? {panel: 'learn', studyPage: 'courses', detail: null} : {})});
  } catch {
    toast('load-failed');
  }
}
