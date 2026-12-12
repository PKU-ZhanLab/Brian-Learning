// Retain all bibliographic records. Only the spatial query population changes.
// Both inside and outside counts must use the same eligible studies.
export function spatialPopulation(studies, offsets, terms, termCount, includeUnknown = false) {
  const eligible = new Uint8Array(studies.space.length);
  const frequencies = new Uint32Array(termCount);
  let size = 0;
  for (let s = 0; s < eligible.length; s++) {
    if (!includeUnknown && studies.space[s] !== 0 && studies.space[s] !== 1) continue;
    eligible[s] = 1;
    size++;
    for (let k = offsets[s]; k < offsets[s + 1]; k++) frequencies[terms[k]]++;
  }
  return {eligible, frequencies, size};
}
