import {useEffect, useMemo, useRef, useState} from 'react';
import {setState, useStore} from './store.js';
import {atOpening} from '../data/firstView.js';
import {loadOpeningTemplate, loadTemplate} from '../data/registry.js';
import {resolveRoi} from '../engine/roi.js';

let templateCache = null;

export function useTemplate() {
  const [template, setTemplate] = useState(templateCache);
  const retry = useStore(s => s.templateRetry);
  const ready = useStore(s => s.bootReady);
  const opening = useStore(s => atOpening(s.cursor));
  useEffect(() => {
    if (!ready) return undefined;
    if (templateCache) {
      setTemplate(templateCache);
      return undefined;
    }
    let alive = true;
    (opening ? loadOpeningTemplate() : loadTemplate())
      .then(loaded => {
        if (!loaded.opening) templateCache = loaded;
        if (alive) {
          setTemplate(loaded);
          setState({templateError: false});
        }
      })
      .catch(() => {
        if (alive) setState({templateError: true});
      });
    return () => {
      alive = false;
    };
  }, [retry, ready, opening]);
  return template?.opening && !opening ? null : template;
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

// Never present the previous cursor as one of a paper's reported locations.
export function useCursorVisible() {
  const focus = useStore(s => s.focus);
  const layers = useStore(s => s.layers);
  const cursor = useStore(s => s.cursor);
  if (focus?.type === 'sources') return false;
  if (!['paper', 'studies'].includes(focus?.type)) return true;
  const points = layers.find(
    l => l.id === 'points:paper' && l.visible && l.version === (focus.study ?? focus.ids?.join(',')),
  )?.points;
  if (!points) return false;
  for (let i = 0; i < points.length; i += 3) {
    if (cursor.every((v, n) => Math.abs(points[i + n] - v) < 0.05)) return true;
  }
  return false;
}
