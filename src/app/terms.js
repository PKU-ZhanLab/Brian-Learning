// Chinese glosses for Neurosynth terms. Terms without a gloss show as published.
import ZH from './terms.zh.json';

export function termLabel(term, lang) {
  if (lang !== 'zh') return term;
  const zh = ZH[term];
  return zh ? `${zh} ${term}` : term;
}

export const termZh = term => ZH[term] || '';
