// Save public identifiers, never a second copy of paper data or HTML.
export function readingKey(value) {
  return typeof value === 'string' && /^(?:[ce]:[\w-]{1,100}|p:[1-9]\d{0,9})$/.test(value);
}
export function validShelf(record) {
  const valid = (items, max, ok) =>
    Array.isArray(items) && items.length <= max && new Set(items).size === items.length && items.every(ok);
  return (
    (record.reading === undefined || valid(record.reading, 3, readingKey)) &&
    (record.bookmarks === undefined ||
      valid(
        record.bookmarks,
        2000,
        k =>
          readingKey(k) ||
          (typeof k === 'string' && /^(?:k:[\w-]{1,100}|r:[a-z0-9-]{1,64}:\d{1,6}|t:[^\n]{1,512})$/.test(k)),
      ))
  );
}
export function matchText(query, values) {
  const needle = String(query).trim().toLowerCase();
  if (!needle) return true;
  const text = values.filter(Boolean).join(' ').toLowerCase();
  return needle.split(/\s+/).every(word => text.includes(word));
}
export const studyColor = ['#1a8ebe', '#ed7137', '#a74dd9'];
export function canPlace(paper, scope) {
  return paper?.space === 'M' || paper?.space === 'T' || (paper?.space === 'U' && scope === 'explore');
}
export function changeReading(keys, key) {
  if (!readingKey(key)) return keys;
  if (keys.includes(key)) return keys.filter(k => k !== key);
  return keys.length < 3 ? [...keys, key] : keys;
}
