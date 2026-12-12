// Both hemispheres have their own rigid display pose. Atlas sampling and
// hit-testing use the original MNI vertices. The default camera looks along +Y.
export function shellPose(name, spread, showCerebellum) {
  const side = name === 'left' ? -1 : name === 'right' ? 1 : 0;
  if (spread) return {visible: !!side, rotation: (side * Math.PI) / 2, x: side * 85};
  return {visible: name !== 'cerebellum' || showCerebellum, rotation: 0, x: 0};
}
export function showCerebellum({layers, registry, focus, cerebellum}) {
  if (cerebellum != null) return cerebellum;
  if (focus?.type === 'region' && focus.atlasId === 'cerebellum') return true;
  const shown = layers.filter(l => l.visible && (l.opacity ?? 1) > 0);
  return !shown.length || shown.some(l => l.kind !== 'atlas' || registry?.byId.get(l.atlasId)?.coverage !== 'cortex');
}
