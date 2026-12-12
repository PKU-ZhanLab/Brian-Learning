// Opt-in, local, aggregate counters. The storage format cannot represent
// a timestamp, search query, URL, atlas label, file name or identifier.
const key = 'neuroatlas.local-counts.1';
export const actions = ['region', 'papers', 'overlap', 'parts', 'inflation', 'compare'];
export function usage() {
  try {
    const raw = JSON.parse(localStorage.getItem(key));
    if (!Array.isArray(raw) || raw.length !== actions.length || !raw.every(n => Number.isSafeInteger(n) && n >= 0))
      return null;
    return raw;
  } catch {
    return null;
  }
}
export function toggleUsage(enabled) {
  try {
    if (enabled) localStorage.setItem(key, JSON.stringify(actions.map(() => 0)));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
export function countActions(previous, state) {
  const changes = [
    previous.focus !== state.focus && state.focus?.type === 'region',
    previous.tab !== state.tab && state.tab === 'papers',
    previous.tab !== state.tab && state.tab === 'overlap',
    !previous.parts && !!state.parts,
    !previous.inflated && !!state.inflated,
    previous.focus?.type !== 'compare' && state.focus?.type === 'compare',
  ];
  if (!changes.includes(true)) return;
  const counts = usage();
  if (!counts) return;
  try {
    localStorage.setItem(key, JSON.stringify(counts.map((n, i) => n + Number(changes[i]))));
  } catch {
    /* optional */
  }
}
