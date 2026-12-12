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

export const isSynthesis = p => ['Review', 'Meta-analysis'].includes(p.type.en);
export function readingRows(curated, matches) {
  const seen = new Map(),
    guides = [];
  for (const match of matches) {
    for (const g of curated.guides || []) if (g.structures.includes(match.id) && !guides.includes(g)) guides.push(g);
    for (const row of curated.papersByStructure.get(match.id) || []) {
      const {paper, region} = row;
      if (seen.has(paper.id)) continue;
      const mirror = match.id.replace(/-([lr])$/, (_, side) => (side === 'l' ? '-r' : '-l'));
      const opposite =
        mirror !== match.id &&
        region.relation === 'review-association' &&
        paper.regions.some(r => r.structure === mirror && r.relation !== 'review-association');
      seen.set(paper.id, {...row, match, ref: curated.references[paper.ref], opposite});
    }
  }
  const priority = guides.flatMap(g => g.readings);
  const rank = ({paper, opposite}) => {
    if (opposite) return 10000;
    const order = priority.indexOf(paper.id);
    if (order >= 0) return order;
    if (isSynthesis(paper)) return 100;
    if (paper.topics.includes('anatomy') || paper.topics.includes('methods')) return 102;
    return 101;
  };
  const rows = [...seen.values()].sort(
    (a, b) => rank(a) - rank(b) || (b.ref.cited ?? -1) - (a.ref.cited ?? -1) || b.ref.year - a.ref.year,
  );
  return {rows, guides};
}
export function findGuides(book, q) {
  const text = cleanQuery(q)
    .replace(/(综述|导读|专题|文献|论文|reviews?|reading|papers?)/gi, ' ')
    .trim();
  return (book.guides || []).filter(g =>
    matchText(text, [
      ...Object.values(g.name),
      ...Object.values(g.question),
      g.keywords,
      ...g.structures.flatMap(k => Object.values(book.structures[k].name)),
    ]),
  );
}
export function cleanQuery(q) {
  return q.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|(?:pmid|doi)\s*:?\s*(?=\d))/i, '');
}
export function matchesReading(book, paper, query) {
  const r = book.references[paper.ref];
  const text = cleanQuery(query).replace(/(综述|荟萃分析)/g, ' $1 ');
  return matchText(text, [
    r.title,
    r.authors,
    r.year,
    r.doi,
    r.pmid,
    r.journal,
    r.summary.zh,
    r.summary.en,
    paper.type.zh,
    paper.type.en,
    ...paper.topics.flatMap(k => Object.values(book.topics[k] || {})),
    ...paper.regions.flatMap(r => Object.values(book.structures[r.structure]?.name || {})),
  ]);
}
