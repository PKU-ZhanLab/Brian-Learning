// A cheap stand-in for mean curvature: how far each vertex sits above (gyrus)
// or below (sulcus) the average of its neighbours, along its normal.
// Returned values are clamped to [-1, 1]; positive is convex.
export function vertexConvexity(positions, indices, normals) {
  const count = positions.length / 3;
  const sums = new Float32Array(count * 3);
  const degree = new Uint16Array(count);
  for (let t = 0; t < indices.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const a = indices[t + c], b = indices[t + ((c + 1) % 3)];
      sums[a * 3] += positions[b * 3];
      sums[a * 3 + 1] += positions[b * 3 + 1];
      sums[a * 3 + 2] += positions[b * 3 + 2];
      degree[a]++;
    }
  }
  let values = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    if (!degree[v]) continue;
    const o = v * 3;
    const dx = positions[o] - sums[o] / degree[v];
    const dy = positions[o + 1] - sums[o + 1] / degree[v];
    const dz = positions[o + 2] - sums[o + 2] / degree[v];
    values[v] = dx * normals[o] + dy * normals[o + 1] + dz * normals[o + 2];
  }
  // Two rounds of neighbour averaging spread the signal from fold lines to fold walls.
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(count);
    const weight = new Uint16Array(count);
    for (let t = 0; t < indices.length; t += 3) {
      for (let c = 0; c < 3; c++) {
        const a = indices[t + c], b = indices[t + ((c + 1) % 3)];
        next[a] += values[b];
        weight[a]++;
      }
    }
    for (let v = 0; v < count; v++) next[v] = weight[v] ? 0.5 * values[v] + (0.5 * next[v]) / weight[v] : values[v];
    values = next;
  }
  let scale = 0;
  for (let v = 0; v < count; v++) scale += Math.abs(values[v]);
  scale = (scale / Math.max(1, count)) * 2.2 || 1;
  for (let v = 0; v < count; v++) values[v] = Math.max(-1, Math.min(1, values[v] / scale));
  return values;
}
