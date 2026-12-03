import {useEffect, useMemo, useRef, useState} from 'react';
import {useStore} from './store.js';
import {loadTemplate} from '../data/registry.js';
import {resolveRoi} from '../engine/roi.js';

let templateCache = null;

export function useTemplate() {
  const [template, setTemplate] = useState(templateCache);
  useEffect(() => {
    if (templateCache) return undefined;
    let alive = true;
    loadTemplate().then(loaded => {
      templateCache = loaded;
      if (alive) setTemplate(loaded);
    }).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return template;
}

/** ROI of the current focus; recomputed when its atlas finishes loading. */
export function useFocusRoi() {
  const focus = useStore(state => state.focus);
  const tick = useStore(state => state.atlasTick);
  return useMemo(() => resolveRoi(focus), [focus, tick]);
}

export function useElementSize(ref) {
  const [size, setSize] = useState({width: 0, height: 0});
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(entries => {
      const box = entries[0].contentRect;
      setSize(previous =>
        Math.abs(previous.width - box.width) < 0.5 && Math.abs(previous.height - box.height) < 0.5
          ? previous
          : {width: box.width, height: box.height},
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

export function useDebounced(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function useLatest(value) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}
