// Statistics behind the function decoding and the term maps.

/**
 * Signed z for a 2x2 association, equal to the square root of the chi-square.
 *   both      items in the group that have the property
 *   group     size of the group
 *   property  items overall that have the property
 *   total     all items
 * Positive when the property is more common inside the group than outside it.
 */
export function associationZ(both, group, property, total) {
  const rest = total - group;
  if (group <= 0 || rest <= 0) return 0;
  const pooled = property / total;
  const variance = pooled * (1 - pooled) * (1 / group + 1 / rest);
  if (variance <= 0) return 0;
  return (both / group - (property - both) / rest) / Math.sqrt(variance);
}

/** Complementary error function; relative error below 1e-6 over the range used here. */
export function erfc(x) {
  if (x < 0) return 2 - erfc(-x);
  if (x > 3) {
    const x2 = x * x;
    return (
      (Math.exp(-x2) / (x * Math.sqrt(Math.PI))) * (1 - 1 / (2 * x2) + 3 / (4 * x2 * x2) - 15 / (8 * x2 * x2 * x2))
    );
  }
  const t = 1 / (1 + 0.3275911 * x);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return poly * Math.exp(-x * x);
}

export const twoTailedP = z => erfc(Math.abs(z) / Math.SQRT2);

/**
 * Benjamini-Hochberg threshold on |z|: the smallest |z| still significant at
 * false-discovery rate q. Infinity when nothing survives. Sorts its input.
 */
export function fdrThreshold(absZ, q) {
  const m = absZ.length;
  if (!m) return Infinity;
  absZ.sort();
  let threshold = Infinity;
  for (let rank = 1; rank <= m; rank++) {
    const z = absZ[m - rank];
    if (twoTailedP(z) <= (q * rank) / m) threshold = z;
  }
  return threshold;
}

// A display cutoff is not evidence of a significant voxel. Keep a missing
// FDR boundary explicit and require an opt-in before showing a manual map.
export function displayMap({threshold, max}) {
  const corrected = Number.isFinite(threshold) && threshold > 0;
  return {corrected, threshold: corrected ? threshold : Math.min(max, 3.3), visible: corrected};
}
