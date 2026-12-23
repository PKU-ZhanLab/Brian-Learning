import {concepts} from '../data/concepts.js';

export const byCode = new Map(concepts.map(c => [c.code, c]));
const compact = text =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s._‐‑–—−-]+/g, '');
const index = concepts.map(concept => ({
  concept,
  words: [...new Set([concept.code, concept.en, concept.zh, ...concept.aliases].map(compact))],
}));

/** Resolve a written side only when the remaining word identifies a concept.
 * An explicit alias wins, e.g. rACC is rostral, not right. */
export function matchConcepts(query) {
  const raw = query.trim().normalize('NFKC');
  const empty = {matches: [], exact: false, hemi: ''};
  if (!raw || raw.length > 120) return empty;
  let key = compact(raw);
  const exact = word => index.filter(row => row.words.includes(word)).map(row => row.concept);
  // With a separator "L PFC" denotes a side. The unseparated lPFC
  // (lateral prefrontal cortex) and rACC (rostral ACC) are distinct terms.
  let matches = /^[lr][\s_.-]/i.test(raw) ? [] : exact(key);
  if (matches.length) return {matches, hemi: '', exact: true};
  const side = raw.match(/^(left|right|lh|rh|[lr](?=[-_.\s]|[A-Z])|[左右](?:侧|側|半球)?)\s*[-_.]?\s*(.+)$/i);
  const suffix = raw.match(/^(.+?)[-_.\s]+(?:\()?(left|right|lh|rh|[lr])\)?$/i);
  const hemi = side || suffix ? (/^[l左]/i.test(side?.[1] || suffix[2]) ? 'L' : 'R') : '';
  if (hemi) {
    key = compact(side?.[2] || suffix[1]);
    matches = exact(key);
    if (matches.length) return {matches, hemi, exact: true};
  }
  // Prefix hints are suggestions only. Never map a partial query to a mask.
  const prefix = compact(raw);
  if (prefix.length < 2) return empty;
  return {
    ...empty,
    matches: index
      .filter(row => row.words.some(word => word.startsWith(prefix)))
      .slice(0, 3)
      .map(row => row.concept),
  };
}

// Compare actual label strings across hemispheres. In particular, the numbers
// in left and right Schaefer labels do not establish homology.
export function sourceKey(atlas, region) {
  if (atlas.id === 'hcp') return region.src.replace(/^[LR]_|_ROI$/g, '');
  if (atlas.id === 'juelich')
    return region.name
      .replace(/ [LR]$/, '')
      .split(' ')
      .at(-1);
  return (region.src || region.name).replace(/^(Left|Right) |_[LR]$/g, '').replaceAll(' ', '_');
}

// In near-midline parcels the voxel distribution may straddle x = 0.
// Use explicit source laterality for browsing without changing any voxels.
export function labelSide(region) {
  if (/^Left |[ _]L$/.test(region.name)) return 'L';
  if (/^Right |[ _]R$/.test(region.name)) return 'R';
  return region.hemi;
}

export function counterpart(atlas, region) {
  const hemi = labelSide(region);
  if (
    atlas.custom ||
    !['L', 'R'].includes(hemi) ||
    !['dk', 'dkt', 'destrieux', 'hcp', 'ho-cort', 'ho-sub', 'aal', 'aal3', 'juelich'].includes(atlas.id)
  )
    return null;
  const identity = r => (r.src || r.name).replace(/^(?:Left |Right |[LR]_)|(?: [LR]|_[LR])$/g, '');
  const key = identity(region);
  const group = atlas.regions.filter(r => identity(r) === key);
  if (group.length !== 2) return null;
  return group.find(r => labelSide(r) === (hemi === 'L' ? 'R' : 'L')) || null;
}

function inSystem(group, system) {
  return (
    group === system ||
    group === system + 'A' ||
    group === system + 'B' ||
    group === system + 'C' ||
    (system === 'Vis' && ['VisCent', 'VisPeri'].includes(group))
  );
}

export function conceptRows(registry, concept) {
  const rows = [];
  if (concept.system) {
    for (const atlas of registry.atlases) {
      if (atlas.custom || (!['yeo7', 'yeo17'].includes(atlas.id) && atlas.family !== 'schaefer')) continue;
      for (const region of atlas.regions) {
        if (inSystem(region.grp, concept.system))
          rows.push({atlas, region, relation: concept.system === 'SalVentAttn' ? 'joint' : 'network'});
      }
    }
    return rows;
  }
  for (const relation of ['named', 'near']) {
    for (const [atlasId, entries] of Object.entries(concept[relation] || {})) {
      const atlas = registry.byId.get(atlasId);
      if (!atlas || atlas.custom) continue;
      const pairs = new Map(entries.split(' ').map(key => [key, []]));
      for (const region of atlas.regions) pairs.get(sourceKey(atlas, region))?.push(region);
      // Keep the two hemispheres of each source label adjacent in the grid.
      for (const pair of pairs.values()) {
        pair.sort((a, b) => labelSide(a).localeCompare(labelSide(b)));
        for (const region of pair) rows.push({atlas, region, relation});
      }
    }
  }
  return rows;
}

export function filterRows(rows, atlasId, hemi) {
  return rows.filter(row => (!atlasId || row.atlas.id === atlasId) && (!hemi || labelSide(row.region) === hemi));
}

export function conceptLink(base, lang, selection) {
  // Start clean even when a project, imported data, or a local-only hash is open.
  const url = new URL(base);
  url.search = '';
  url.hash = '';
  url.searchParams.set('lang', lang);
  url.searchParams.set('concept', selection.code);
  // The standalone "atlas" query key belongs to the 4.x project reader.
  if (selection.atlasId) url.searchParams.set('inAtlas', selection.atlasId);
  if (selection.hemi) url.searchParams.set('hemi', selection.hemi);
  return url.href;
}

export function readConceptLink(search, registry) {
  const values = new URLSearchParams(search);
  if (!values.has('concept')) return null;
  const code = values.get('concept').toLowerCase();
  const concept = concepts.find(c => c.code.toLowerCase() === code);
  if (!concept) return null;
  const hemi = values.get('hemi') || '',
    atlasId = values.get('inAtlas') || '';
  if (!['', 'L', 'R'].includes(hemi) || !filterRows(conceptRows(registry, concept), atlasId, hemi).length) return null;
  return {code: concept.code, hemi, atlasId};
}
