import {associationZ} from './stats.js';

// Same selection, cohort frequencies and tie order for on-demand masks and
// precomputed regions. Store integer counts only; z and rates stay full precision.
export function rankTerms(inside, withTerm, terms, cohort) {
  const outside = cohort.size - inside;
  if (inside < 5 || outside < 5) return [];
  const rows = [];
  for (let t = 0; t < terms.length; t++) {
    const term = terms[t],
      frequency = cohort.frequencies[t];
    if (term.k === 'other' || frequency < 20 || withTerm[t] < 3) continue;
    const z = associationZ(withTerm[t], inside, frequency, cohort.size);
    if (z >= 1.5)
      rows.push({
        term: term.t,
        kind: term.k,
        n: withTerm[t],
        total: frequency,
        z,
        here: withTerm[t] / inside,
        elsewhere: (frequency - withTerm[t]) / outside,
      });
  }
  const counts = {};
  return rows.sort((a, b) => b.z - a.z).filter(row => (counts[row.kind] = (counts[row.kind] || 0) + 1) <= 40);
}

export function expandSummary([studies, rows], size) {
  return {
    studies,
    terms: rows.map(([term, kind, n, total]) => ({
      term,
      kind,
      n,
      total,
      z: associationZ(n, studies, total, size),
      here: n / studies,
      elsewhere: (total - n) / (size - studies),
    })),
  };
}
