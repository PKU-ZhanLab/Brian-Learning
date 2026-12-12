// The painted ground behind the brain: a pond in short horizontal strokes,
// after the water-lily canvases. Drawn once per size and theme, at one pixel
// per CSS pixel, so the browser's upscaling softens it like wet paint.

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rgba = ([r, g, b], a) => `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${a})`;

export function paintGround(canvas, width, height, ground) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Sky reflected in still water: lighter above, deeper below.
  const wash = ctx.createLinearGradient(0, 0, 0, height);
  wash.addColorStop(0, rgba(ground.top, 1));
  wash.addColorStop(0.55, rgba(ground.base, 1));
  wash.addColorStop(1, rgba(ground.bottom, 1));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);

  // The same strokes every time: the year Impression, soleil levant was shown.
  const random = seeded(1874);
  const count = Math.min(9000, Math.round(((width * height) / 230) * ground.strength));
  ctx.lineCap = 'round';
  // Wet edges: each stroke bleeds a little into the next.
  ctx.filter = 'blur(1px)';
  for (let n = 0; n < count; n++) {
    const x = random() * width;
    const y = random() * height;
    const depth = y / height;
    const deep = random() < 0.06 + 0.2 * depth;
    const palette = deep ? ground.deep : ground.strokes;
    const colour = palette[(random() * palette.length) | 0];
    const shift = (random() - 0.5) * 14;
    const length = (14 + random() * 36) * (0.65 + depth * 0.7);
    const weight = (3 + random() * 6) * (0.75 + depth * 0.55);
    const angle = (random() - 0.5) * 0.38;
    const bend = (random() - 0.5) * weight * 1.4;
    const dx = (Math.cos(angle) * length) / 2;
    const dy = (Math.sin(angle) * length) / 2;
    // Many thin layers rather than a few loud dabs, so the strokes merge into water.
    ctx.strokeStyle = rgba(colour.map(v => v + shift), deep ? 0.1 + random() * 0.16 : 0.14 + random() * 0.24);
    ctx.lineWidth = weight;
    ctx.beginPath();
    ctx.moveTo(x - dx, y - dy);
    ctx.quadraticCurveTo(x, y + bend, x + dx, y + dy);
    ctx.stroke();
  }

  ctx.filter = 'none';

  // Light gathers a little where the subject sits; the water stays painted round it.
  const cx = width / 2;
  const cy = height * 0.4;
  const radius = Math.max(width, height) * 0.5;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  glow.addColorStop(0, rgba(ground.top, 0.42));
  glow.addColorStop(0.5, rgba(ground.top, 0.16));
  glow.addColorStop(1, rgba(ground.top, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}
