// Literature engine. Runs in a worker and answers four kinds of question over
// the Neurosynth v7 coordinate database:
//
//   which studies report a peak inside this ROI            roiPapers
//   which terms those studies use more than the rest       decode
//   where studies using a term report peaks more often     termMap
//   what a single study reports                            study
//
// All spatial work happens on the shared 2 mm MNI152 grid (91 x 109 x 91).
import {
  titleRelevance,
  functions,
  indexFunctions,
  countFunctions,
  functionBit,
  compareStudies,
  eraMatches,
} from './paperFilters.js';
import rawCitations from '../../data-sources/v5/citations.json?raw';
import {fetchJson, fetchTyped} from '../data/fetch.js';
import {spatialPopulation} from './cohort.js';
import {associationZ, fdrThreshold} from './stats.js';

const NX = 91,
  NY = 109,
  NZ = 91,
  SIZE = NX * NY * NZ;
const KERNEL_MM = 6;

const impact = JSON.parse(rawCitations);
let dbPromise = null;

function buildKernel() {
  const reach = Math.floor(KERNEL_MM / 2);
  const offsets = [];
  for (let k = -reach; k <= reach; k++) {
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        if (4 * (i * i + j * j + k * k) <= KERNEL_MM * KERNEL_MM) offsets.push(i, j, k, i + NX * (j + NY * k));
      }
    }
  }
  return {offsets: Int32Array.from(offsets), reach};
}

async function load() {
  const index = await fetchJson('v5/lit/index.json');
  const files = index.files;
  const [studies, peaks, peakOffsets, terms, termOffsetsByStudy, termsByStudy, brain] = await Promise.all([
    fetchJson(files.studies.file, {sha256: files.studies.sha256}),
    fetchTyped(files.peaks.file, 'int16', {sha256: files.peaks.sha256}),
    fetchTyped(files.peakOffsets.file, 'uint32', {sha256: files.peakOffsets.sha256}),
    fetchJson(files.terms.file, {sha256: files.terms.sha256}),
    fetchTyped(files.studyTermOffsets.file, 'uint32', {sha256: files.studyTermOffsets.sha256}),
    fetchTyped(files.studyTerms.file, 'uint16', {sha256: files.studyTerms.sha256}),
    fetchTyped('v5/template/brain-mask-2mm.bin.gz', 'uint8'),
  ]);
  const studyCount = studies.pmid.length;
  const peakCount = peaks.length / 3;

  // Reference-grid voxel of every peak (-1 outside the grid).
  const peakVoxel = new Int32Array(peakCount);
  for (let p = 0; p < peakCount; p++) {
    const i = Math.round((peaks[p * 3] / 10 + 90) / 2);
    const j = Math.round((peaks[p * 3 + 1] / 10 + 126) / 2);
    const k = Math.round((peaks[p * 3 + 2] / 10 + 72) / 2);
    peakVoxel[p] = i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : i + NX * (j + NY * k);
  }

  // Invert study -> terms into term -> studies.
  const termCount = terms.length;
  const studyOffsetsByTerm = new Uint32Array(termCount + 1);
  for (let n = 0; n < termsByStudy.length; n++) studyOffsetsByTerm[termsByStudy[n] + 1]++;
  for (let t = 0; t < termCount; t++) studyOffsetsByTerm[t + 1] += studyOffsetsByTerm[t];
  const studiesByTerm = new Uint16Array(termsByStudy.length);
  const fill = studyOffsetsByTerm.slice(0, termCount);
  for (let s = 0; s < studyCount; s++) {
    for (let n = termOffsetsByStudy[s]; n < termOffsetsByStudy[s + 1]; n++) studiesByTerm[fill[termsByStudy[n]]++] = s;
  }

  const base = {
    index,
    studies,
    peaks,
    peakOffsets,
    peakVoxel,
    terms,
    termOffsetsByStudy,
    termsByStudy,
    studyOffsetsByTerm,
    studiesByTerm,
    brain,
    studyCount,
    peakCount,
    termCount,
    termIndex: new Map(terms.map((term, n) => [term.t, n])),
    pmidIndex: new Map(studies.pmid.map((pmid, n) => [pmid, n])),
    kernel: buildKernel(),
    haystack: null,
    allCounts: null,
    rois: new Map(),
    maps: new Map(),
  };
  base.functionTags = indexFunctions(base);
  const cohort = include => spatialPopulation(studies, termOffsetsByStudy, termsByStudy, termCount, include);
  return {
    reported: {...base, cohort: cohort(false)},
    explore: {...base, cohort: cohort(true), rois: new Map(), maps: new Map()},
  };
}

const database = () =>
  (dbPromise ||= load().catch(error => {
    dbPromise = null;
    throw error;
  }));

function record(db, s, extra) {
  const meta = db.studies;
  return {
    pmid: meta.pmid[s],
    pubmedId: impact.matchedByDoi[meta.pmid[s]]?.pmid || meta.pmid[s],
    doi: meta.doi[s],
    year: meta.year[s],
    journal: meta.journals[meta.journal[s]],
    title: meta.title[s],
    authors: meta.authors[s],
    space: 'MTU'[meta.space[s]],
    peaks: meta.peaks[s],
    cited: impact.counts[meta.pmid[s]] ?? null,
    ...extra,
  };
}

// ---- ROI queries -----------------------------------------------------------

function roiEntry(db, key, mask) {
  if (db.rois.has(key)) {
    const hit = db.rois.get(key);
    db.rois.delete(key);
    db.rois.set(key, hit);
    return hit;
  }
  if (!mask) throw new Error('need-mask');
  const {peakOffsets, peakVoxel, studyCount} = db;
  const hits = new Uint16Array(studyCount);
  let count = 0;
  for (let s = 0; s < studyCount; s++) {
    if (!db.cohort.eligible[s]) continue;
    let n = 0;
    for (let p = peakOffsets[s]; p < peakOffsets[s + 1]; p++) {
      const voxel = peakVoxel[p];
      if (voxel >= 0 && mask[voxel]) n++;
    }
    if (n) {
      hits[s] = n;
      count++;
    }
  }
  const entry = {hits, count, mask, facets: countFunctions(db.functionTags, hits)};
  db.rois.set(key, entry);
  if (db.rois.size > 8) db.rois.delete(db.rois.keys().next().value);
  return entry;
}

function decode(db, {key, mask}) {
  const roi = roiEntry(db, key, mask);
  const {studyCount, termCount, termOffsetsByStudy, termsByStudy, terms} = db;
  const inside = roi.count;
  const outside = db.cohort.size - inside;
  if (inside < 5 || outside < 5) return {studies: inside, terms: []};
  const withTerm = new Uint32Array(termCount);
  for (let s = 0; s < studyCount; s++) {
    if (!roi.hits[s]) continue;
    for (let n = termOffsetsByStudy[s]; n < termOffsetsByStudy[s + 1]; n++) withTerm[termsByStudy[n]]++;
  }
  const rows = [];
  for (let t = 0; t < termCount; t++) {
    const term = terms[t];
    const frequency = db.cohort.frequencies[t];
    if (term.k === 'other' || frequency < 20 || withTerm[t] < 3) continue;
    const z = associationZ(withTerm[t], inside, frequency, db.cohort.size);
    if (z < 1.5) continue;
    rows.push({
      term: term.t,
      kind: term.k,
      z,
      here: withTerm[t] / inside,
      elsewhere: (frequency - withTerm[t]) / outside,
      n: withTerm[t],
      total: frequency,
    });
  }
  rows.sort((a, b) => b.z - a.z);
  const perKind = {};
  const out = [];
  for (const row of rows) {
    perKind[row.kind] = (perKind[row.kind] || 0) + 1;
    if (perKind[row.kind] <= 40) out.push(row);
  }
  return {studies: inside, terms: out};
}

function matchText(db) {
  if (!db.haystack) {
    const meta = db.studies;
    db.haystack = meta.title.map((title, s) =>
      `${title}\n${meta.authors[s]}\n${meta.journals[meta.journal[s]]}\n${meta.year[s]}\n${meta.pmid[s]}\n${impact.matchedByDoi[meta.pmid[s]]?.pmid || ''}\n${meta.doi[s] || ''}`.toLowerCase(),
    );
  }
  return db.haystack;
}

function tokens(query) {
  return String(query || '')
    .trim()
    .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|(?:pmid|doi)\s*:?\s*(?=\d))/i, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
}

function roiPapers(db, {key, mask, query, sort = 'relevant', topic = '', era = '', regionName = '', limit = 5}) {
  const roi = roiEntry(db, key, mask);
  const bit = functionBit(topic);
  const words = tokens(query);
  const haystack = words.length ? matchText(db) : null;
  const ids = [];
  for (let s = 0; s < db.studyCount; s++) {
    if (!roi.hits[s] || (bit && !(bit & db.functionTags[s])) || !eraMatches(db.studies.year[s], era)) continue;
    if (haystack && !words.every(word => haystack[s].includes(word))) continue;
    ids.push(s);
  }
  const ranks =
    sort === 'relevant'
      ? titleRelevance(db.studies.title, ids, functions.find(f => f[0] === topic)?.[3] || [], regionName)
      : null;
  ids.sort((a, b) => compareStudies(a, b, sort, db.studies, impact.counts, roi.hits, ranks));
  return {
    total: ids.length,
    all: roi.count,
    facets: roi.facets,
    citationDate: impact.date,
    papers: ids.slice(0, limit).map(s => record(db, s, {hits: roi.hits[s], titleMatch: ranks?.get(s)})),
  };
}

function roiPmids(db, args) {
  return roiPapers(db, {...args, limit: db.studyCount}).papers;
}

// ---- Term maps -------------------------------------------------------------

/** Number of studies with a peak within the kernel of each voxel. */
function activationCounts(db, list, length) {
  const {peakOffsets, peakVoxel, brain, kernel} = db;
  const counts = new Uint16Array(SIZE);
  const stamp = new Int32Array(SIZE).fill(-1);
  const {offsets, reach} = kernel;
  for (let n = 0; n < length; n++) {
    const s = list ? list[n] : n;
    if (!db.cohort.eligible[s]) continue;
    for (let p = peakOffsets[s]; p < peakOffsets[s + 1]; p++) {
      const voxel = peakVoxel[p];
      if (voxel < 0) continue;
      const i = voxel % NX,
        j = ((voxel / NX) | 0) % NY,
        k = (voxel / (NX * NY)) | 0;
      const safe = i >= reach && j >= reach && k >= reach && i < NX - reach && j < NY - reach && k < NZ - reach;
      for (let o = 0; o < offsets.length; o += 4) {
        if (!safe) {
          const ii = i + offsets[o],
            jj = j + offsets[o + 1],
            kk = k + offsets[o + 2];
          if (ii < 0 || jj < 0 || kk < 0 || ii >= NX || jj >= NY || kk >= NZ) continue;
        }
        const target = voxel + offsets[o + 3];
        if (!brain[target] || stamp[target] === s) continue;
        stamp[target] = s;
        counts[target]++;
      }
    }
  }
  return counts;
}

function termMap(db, {term}) {
  const t = db.termIndex.get(term);
  if (t === undefined) return {missing: true};
  if (db.maps.has(term)) {
    const cached = db.maps.get(term);
    return {...cached, data: cached.data.slice()};
  }
  db.allCounts ||= activationCounts(db, null, db.studyCount);
  const start = db.studyOffsetsByTerm[t],
    end = db.studyOffsetsByTerm[t + 1];
  const list = db.studiesByTerm.subarray(start, end).filter(s => db.cohort.eligible[s]);
  const termCounts = activationCounts(db, list, list.length);
  const data = new Float32Array(SIZE);
  const inBrain = [];
  let max = 0;
  for (let v = 0; v < SIZE; v++) {
    if (!db.brain[v] || !db.allCounts[v]) continue;
    const z = associationZ(termCounts[v], list.length, db.allCounts[v], db.cohort.size);
    data[v] = z;
    inBrain.push(Math.abs(z));
    if (z > max) max = z;
  }
  const threshold = fdrThreshold(Float32Array.from(inBrain), 0.01);
  const result = {
    term,
    studies: list.length,
    kind: db.terms[t].k,
    max,
    threshold: Number.isFinite(threshold) ? threshold : null,
    data,
  };
  db.maps.set(term, result);
  if (db.maps.size > 6) db.maps.delete(db.maps.keys().next().value);
  return {...result, data: data.slice()};
}

function termPapers(db, {term, query, sort = 'relevant', era = '', limit = 5}) {
  const t = db.termIndex.get(term);
  if (t === undefined) return {total: 0, papers: []};
  const words = tokens(query);
  const haystack = words.length ? matchText(db) : null;
  const ids = [];
  for (let n = db.studyOffsetsByTerm[t]; n < db.studyOffsetsByTerm[t + 1]; n++) {
    const s = db.studiesByTerm[n];
    if (!db.cohort.eligible[s] || !eraMatches(db.studies.year[s], era)) continue;
    if (haystack && !words.every(word => haystack[s].includes(word))) continue;
    ids.push(s);
  }
  const ranks = sort === 'relevant' ? titleRelevance(db.studies.title, ids, [term]) : null;
  ids.sort((a, b) => compareStudies(a, b, sort, db.studies, impact.counts, null, ranks));
  return {
    total: ids.length,
    citationDate: impact.date,
    papers: ids.slice(0, limit).map(s => record(db, s, {titleMatch: ranks?.get(s)})),
  };
}

// ---- Single study and search ----------------------------------------------

function study(db, {pmid}) {
  const s = db.pmidIndex.get(Number(pmid));
  if (s === undefined) return {missing: true};
  const start = db.peakOffsets[s],
    end = db.peakOffsets[s + 1];
  const points = new Float32Array((end - start) * 3);
  for (let p = start, n = 0; p < end; p++) {
    points[n++] = db.peaks[p * 3] / 10;
    points[n++] = db.peaks[p * 3 + 1] / 10;
    points[n++] = db.peaks[p * 3 + 2] / 10;
  }
  const terms = [];
  for (let n = db.termOffsetsByStudy[s]; n < db.termOffsetsByStudy[s + 1]; n++) {
    const term = db.terms[db.termsByStudy[n]];
    if (term.k === 'concept' || term.k === 'clinical') terms.push({term: term.t, kind: term.k, n: term.n});
  }
  terms.sort((a, b) => a.n - b.n);
  return {paper: record(db, s), points, terms: terms.slice(0, 24)};
}

function search(db, {query, limit = 8}) {
  let text = String(query || '')
    .trim()
    .toLowerCase()
    .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|(?:pmid|doi)\s*:?\s*)/, '');
  if (text.length < 2) return {terms: [], papers: []};
  for (const [old, current] of Object.entries(impact.matchedByDoi)) if (String(current.pmid) === text) text = old;
  const termHits = [];
  for (const term of db.terms) {
    if (term.k === 'other' || term.n < 10) continue;
    const at = term.t.indexOf(text);
    if (at < 0) continue;
    const boundary = at === 0 || term.t[at - 1] === ' ';
    const rank = (term.t === text ? 0 : at === 0 ? 1 : boundary ? 2 : 3) + (term.k === 'concept' ? 0 : 0.5);
    termHits.push({term: term.t, n: db.cohort.frequencies[db.termIndex.get(term.t)], kind: term.k, rank});
  }
  termHits.sort((a, b) => a.rank - b.rank || b.n - a.n);

  const words = tokens(text);
  const haystack = matchText(db);
  const meta = db.studies;
  const paperHits = [];
  for (let s = 0; s < db.studyCount; s++) {
    if (!words.every(word => haystack[s].includes(word))) continue;
    const title = meta.title[s].toLowerCase();
    const rank = String(meta.pmid[s]) === text ? 0 : words.every(word => title.includes(word)) ? 1 : 2;
    paperHits.push({s, rank});
  }
  paperHits.sort((a, b) => a.rank - b.rank || meta.year[b.s] - meta.year[a.s]);
  return {
    terms: termHits.slice(0, 6).map(({rank, ...rest}) => rest),
    papers: paperHits.slice(0, limit).map(({s}) => record(db, s)),
    paperTotal: paperHits.length,
  };
}

function info(db) {
  return {
    studies: db.studyCount,
    peaks: db.peakCount,
    terms: db.termCount,
    source: db.index.source,
    built: db.index.built,
    kernel: KERNEL_MM,
  };
}

// Fetch only citation fields for saved papers. No peak arrays, note text
// or network requests are needed to filter an existing reading list.
function citations(db, {ids}) {
  return ids.flatMap(id => {
    const s = db.pmidIndex.get(+id);
    return s === undefined ? [] : [record(db, s)];
  });
}
const handlers = {citations, info, decode, roiPapers, roiPmids, termMap, termPapers, study, search};

self.onmessage = async event => {
  const {id, method, args} = event.data;
  try {
    const db = (await database())[event.data.scope === 'explore' ? 'explore' : 'reported'];
    const result = handlers[method](db, args || {});
    const transfer = [];
    if (result?.data instanceof Float32Array) transfer.push(result.data.buffer);
    if (result?.points instanceof Float32Array) transfer.push(result.points.buffer);
    self.postMessage({id, result}, transfer);
  } catch (error) {
    self.postMessage({id, error: String(error?.message || error)});
  }
};
