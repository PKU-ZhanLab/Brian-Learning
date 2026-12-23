// Normalize public citations only. Unknown URLs, author names and free text stay intact.
export function cleanQuery(value) {
  const text = value.trim().normalize('NFKC');
  const pmid = text.match(
    /^(?:(?:https?:\/\/)?(?:pubmed\.ncbi\.nlm\.nih\.gov\/|(?:www\.)?ncbi\.nlm\.nih\.gov\/pubmed\/)|pmid\s*:?\s*)([1-9]\d{0,9})\/?(?:[?#].*)?$/i,
  );
  if (pmid) return pmid[1];
  let doi = text.replace(/^doi\s*:?\s*(?=\d|https?:)/i, '').replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i, '');
  if (/^10\.\d{4,9}(?:\/|%2f)/i.test(doi)) {
    if (/doi\.org\//i.test(text)) doi = doi.split(/[?#]/)[0];
    try {
      doi = decodeURIComponent(doi);
    } catch {
      // Retain a literal percent sign in pasted identifiers.
    }
    return doi.replace(/[.,。，]+$/u, '');
  }
  return text;
}

// Only an entire, unambiguous triple is a coordinate. Never extract three
// arbitrary numbers from a DOI, citation, date, interval or another space.
export function coordinateInput(value) {
  const text = value
    .trim()
    .normalize('NFKC')
    .replace(/[−–—﹣]/g, '-');
  const explicit = /^MNI(?:152)?(?=\s|[:,[(]|坐标|座標|$)/i.test(text);
  if (/^(?:talairach|tal)\b/i.test(text) && /\d/.test(text)) return {issue: 'space'};
  let body = text
    .replace(/^MNI(?:152)?(?:\s*(?:coordinates?|坐标|座標))?\s*:?\s*/i, '')
    .replace(/(\d|\]|\))\s*mm\b/gi, '$1')
    .trim();
  const brackets = {'(': ')', '[': ']', '{': '}'};
  if (brackets[body[0]] === body.at(-1) && body.length > 1) body = body.slice(1, -1).trim();
  const labelled = /^[xyz]\s*[=:]/i.test(body);
  const suspicious =
    (explicit && /\d/.test(body)) ||
    labelled ||
    (/^[\s\d+\-.,;()[\]{}，、]+$/.test(body) && /[,\s;、]/.test(body) && /\d/.test(body));
  if (!suspicious) return {};
  const fields = body
    .replace(/\s*[,;、]\s*/g, ',')
    .replace(/\s*([=:])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .split(/[,\s]/);
  const bad = {issue: 'format'};
  if (fields.length !== 3) return bad;
  const point = [];
  for (const [index, field] of fields.entries()) {
    const parsed = field.match(/^(?:([xyz])[=:])?([+-]?(?:\d+(?:\.\d+)?|\.\d+))(?:mm)?$/i);
    if (!parsed || !!parsed[1] !== labelled) return bad;
    const axis = labelled ? 'xyz'.indexOf(parsed[1].toLowerCase()) : index;
    if (point[axis] !== undefined) return bad;
    point[axis] = Number(parsed[2]);
  }
  if (Math.abs(point[0]) > 100 || point[1] < -130 || point[1] > 100 || point[2] < -90 || point[2] > 110)
    return {issue: 'range'};
  return {point};
}
