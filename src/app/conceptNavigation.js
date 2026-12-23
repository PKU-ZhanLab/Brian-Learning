import {addAtlasLayer, focusRegion, getState, setState, toast} from './store.js';
import {readConceptLink, conceptLink} from '../engine/concepts.js';

export function openConcept(code, hemi = '', atlasId = '') {
  setState({panel: 'concept', concept: {code, hemi, atlasId}});
}

export function restoreConcept(registry) {
  const url = new URL(location.href);
  if (!url.searchParams.has('concept')) return;
  const initial = readConceptLink(url.search, registry);
  // Consume the entry point once so future project/ROI links stay independent.
  for (const key of ['concept', 'hemi', 'inAtlas']) url.searchParams.delete(key);
  history.replaceState(history.state, '', url);
  if (url.hash || getState().panel) return;
  if (initial) setState({panel: 'concept', concept: initial});
  else toast('invalid-concept');
}

export async function copyConcept(selection) {
  const {lang} = getState();
  const link = conceptLink(location.href, lang, selection);
  try {
    await navigator.clipboard.writeText(link);
    toast('copied');
  } catch {
    window.prompt(lang === 'zh' ? '复制词条链接' : 'Copy concept link', link);
  }
}

export function selectConceptRegion(atlasId, regionId, selection) {
  const {activeAtlas, layers} = getState();
  const visible = layers.some(l => l.atlasId === atlasId && l.visible && l.opacity);
  if (!visible || activeAtlas !== atlasId) addAtlasLayer(atlasId);
  focusRegion(atlasId, regionId);
  setState({
    panel: null,
    conceptReturn: {atlasId, regionId, selection},
    sheet: matchMedia('(max-width:940px)').matches ? 'inspect' : null,
  });
}
