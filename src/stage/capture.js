// The view registers only while its WebGL scene is ready. Importing this
// bridge never loads three.js in a slices-only browser.
let current;
export function registerScene(scene) {
  current = scene;
  return () => {
    if (current === scene) current = null;
  };
}
export function renderViews(width, views) {
  if (!current) throw Error('not-ready');
  return current.renderViews(width, views);
}
export const hasScene = () => Boolean(current);
