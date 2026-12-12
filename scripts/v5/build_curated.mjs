// Export the hand-curated region notes and paper records (written for v4) as
// one compact JSON file the app loads on demand.
//
//   node scripts/v5/build_curated.mjs
//
// Sources: data-sources/curated-v4 and data-sources/v5/reading.json. The
// script only reshapes, pairs Chinese with English, and links structures to
// atlas labels.
import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const load = file => import(pathToFileURL(join(root, 'data-sources', 'curated-v4', file)).href);
const catalog = await load('data/catalog.js');
const literature = await load('data/literature.js');
const {localizeStructure} = await load('i18n/catalog-en.js');
const {localizeReference} = await load('i18n/references-en.js');

const pair = (zh, en) => ({zh: zh || '', en: en || zh || ''});
const FIELDS = ['anatomy', 'function', 'cognition', 'clinical'];

const readLabels = id =>
  JSON.parse(readFileSync(join(root, 'public', 'data', 'v5', 'atlas', `${id}.labels.json`), 'utf8'));
const dkByConcept = new Map(
  readLabels('dk')
    .filter(label => label.concept)
    .map(label => [label.concept, label.id]),
);
const hoSub = readLabels('ho-sub');
const HO_NAMES = {
  thalamus: 'Thalamus',
  hippocampus: 'Hippocampus',
  amygdala: 'Amygdala',
  caudate: 'Caudate',
  putamen: 'Putamen',
  pallidum: 'Pallidum',
  accumbens: 'Accumbens',
  'lateral-ventricle': 'Lateral Ventricle',
};

// Match only complete, side-specific names. No schematic coordinates or
// teaching paths from the previous edition enter spatial calculations.
const fibres = {
  corticospinal: 'Corticospinal tract',
  uncinate: 'Uncinate fasciculus',
  'superior-longitudinal': 'Superior longitudinal fasciculus',
  'inferior-longitudinal': 'Inferior longitudinal fasciculus',
  'inferior-fronto-occipital': 'Inferior fronto-occipital fasciculus',
};
const lists = new Map(['jhu-tracts', 'jhu-labels', 'aal3'].map(id => [id, readLabels(id)]));
function atlasLinks(structure) {
  const links = [];
  if (dkByConcept.has(structure.id)) links.push(['dk', dkByConcept.get(structure.id)]);
  const match = structure.id.match(/^([a-z-]+)-(l|r)$/);
  if (match && HO_NAMES[match[1]]) {
    const name = `${match[2] === 'l' ? 'Left' : 'Right'} ${HO_NAMES[match[1]]}`;
    const label = hoSub.find(item => item.name === name);
    if (label) links.push(['ho-sub', label.id]);
  }
  if (match) {
    const [, key, side] = match;
    const suffix = side.toUpperCase();
    const names = [
      ['jhu-tracts', fibres[key] && fibres[key] + ' ' + suffix],
      ['jhu-labels', key === 'medial-lemniscus' && 'Medial lemniscus ' + suffix],
      ['aal3', key === 'red-nucleus' && 'Red_N_' + suffix],
    ];
    for (const [atlas, name] of names) {
      if (!name) continue;
      const label = lists.get(atlas).find(s => s.name === name);
      if (!label) throw Error('Missing atlas label ' + name);
      links.push([atlas, label.id]);
    }
  }
  return links;
}

const usedReferences = new Set();
const structures = {};
for (const structure of catalog.structures) {
  const links = atlasLinks(structure);
  for (const ref of structure.references || []) usedReferences.add(ref);
  const en = localizeStructure(structure, 'en');
  const evidence = [];
  for (const field of FIELDS) {
    const zhItems = structure.evidence?.[field] || [];
    const enItems = en.evidence?.[field] || [];
    zhItems.forEach((item, n) => {
      usedReferences.add(item.refId);
      evidence.push({
        field,
        ref: item.refId,
        claim: pair(item.claim, enItems[n]?.claim),
        scope: pair(item.scope, enItems[n]?.scope),
      });
    });
  }
  structures[structure.id] = {
    name: pair(structure.name, en.en || structure.en),
    aliases: structure.aliases || [],
    category: structure.category,
    references: structure.references || [],
    notes: Object.fromEntries(FIELDS.map(field => [field, pair(structure[field], en[field])])),
    level: structure.evidence?.level || null,
    evidence,
    atlas: links,
  };
}

const papers = [];
for (const paper of literature.literaturePapers) {
  const regions = paper.mappedRegions
    .filter(region => structures[region.structureId])
    .map(region => ({
      structure: region.structureId,
      relation: region.relation,
      direct: Boolean(region.directEvidence),
      limits: region.limitations || null,
    }));
  usedReferences.add(paper.referenceId);
  papers.push({
    id: paper.id,
    ref: paper.referenceId,
    modalities: paper.modalities,
    topics: paper.topics,
    species: paper.speciesLabel,
    type: paper.studyTypeLabel,
    strength: paper.associationStrengthLabel,
    population: paper.population,
    regions,
  });
}

const allReferences = new Map();
for (const reference of [...catalog.references, ...(literature.additionalLiteratureReferences || [])])
  allReferences.set(reference.id, reference);
const references = {};
for (const id of usedReferences) {
  const reference = allReferences.get(id);
  if (!reference) continue;
  const en = localizeReference(reference, 'en');
  references[id] = {
    authors: reference.authors,
    year: reference.year,
    title: reference.title,
    journal: reference.journal,
    volume: reference.volume || '',
    pages: reference.pages || '',
    pmid: reference.pmid || '',
    doi: reference.doi || '',
    url: reference.url || '',
    summary: pair(reference.summary, en.summary),
  };
}

const labelled = list => Object.fromEntries(list.map(item => [item.id, item.label]));
const debates = literature.literatureDebates.map(debate => ({
  id: debate.id,
  title: debate.title,
  status: debate.status,
  structures: debate.regionIds.filter(id => structures[id]),
  papers: debate.papers.map(item => ({ref: item.referenceId, modality: item.modality, claim: item.claim})),
}));
for (const debate of debates) {
  for (const item of debate.papers) {
    if (references[item.ref] || !allReferences.has(item.ref)) continue;
    const reference = allReferences.get(item.ref);
    references[item.ref] = {
      authors: reference.authors,
      year: reference.year,
      title: reference.title,
      journal: reference.journal,
      volume: reference.volume || '',
      pages: reference.pages || '',
      pmid: reference.pmid || '',
      doi: reference.doi || '',
      url: reference.url || '',
      summary: pair(reference.summary, localizeReference(reference, 'en').summary),
    };
  }
}

// New readings link to anatomy for study only. They do not add a single
// coordinate to Neurosynth or change a reference mask.
const reading = JSON.parse(readFileSync(join(root, 'data-sources/v5/reading.json'), 'utf8'));
for (const item of reading.articles) {
  const {pmid, type, topics, modalities, structures: sites, limits, population, review, ...citation} = item;
  const id = 'pm' + pmid;
  if (
    Object.values(references).some(r => String(r.pmid) === pmid || r.doi?.toLowerCase() === citation.doi.toLowerCase())
  )
    throw new Error('Duplicate reading ' + pmid);
  references[id] = {...citation, pmid, url: 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/'};
  papers.push({
    id,
    ref: id,
    type,
    topics,
    modalities,
    population,
    limits,
    strength: pair('主题阅读', 'Background reading'),
    regions: sites.map(structure => ({structure, relation: 'reading', direct: false, limits})),
  });
}
const impact = JSON.parse(readFileSync(join(root, 'data-sources/v5/citations.json'), 'utf8'));
for (const ref of Object.values(references)) ref.cited = impact.counts[ref.pmid] ?? null;
const curated = {
  citationDate: impact.date,
  schema: 'neuroatlas-curated-v5',
  source: 'data-sources/curated-v4 + data-sources/v5/reading.json',
  guides: reading.guides,
  structures,
  papers,
  references,
  modalities: labelled(literature.literatureModalities),
  topics: labelled(literature.literatureTopics),
  debates,
};
const raw = Buffer.from(JSON.stringify(curated));
const packed = gzipSync(raw, {level: 9});
writeFileSync(join(root, 'public', 'data', 'v5', 'curated.json.gz'), packed);
const modalityCounts = {};
for (const paper of papers)
  for (const modality of paper.modalities) modalityCounts[modality] = (modalityCounts[modality] || 0) + 1;
console.log(
  `structures ${Object.keys(structures).length} · papers ${papers.length} · references ${Object.keys(references).length} · debates ${debates.length}`,
);
console.log('modalities', modalityCounts);
console.log(`curated.json.gz ${(packed.length / 1024).toFixed(0)} KB (raw ${(raw.length / 1024).toFixed(0)} KB)`);
