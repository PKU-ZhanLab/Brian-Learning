// Label palettes and statistical colour maps.

export function oklchToRgb(L, C, hueDegrees) {
  const h = (hueDegrees * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channel = v => {
    const c = Math.min(1, Math.max(0, v));
    return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
  };
  return [
    channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** The same key for a region and its mirror twin, so both get one hue. */
export function homologKey(label) {
  return String(label.src || label.name)
    .toLowerCase()
    .replace(/\b(left|right)\b/g, '')
    .replace(/(^|_)(lh|rh)(_|$)/g, '_')
    .replace(/[\s_]+(l|r)$/g, '')
    .replace(/\((l|r)\)/g, '')
    .replace(/[\s_]+/g, ' ')
    .trim();
}

const LIGHTNESS = [0.76, 0.66, 0.82, 0.71];

/**
 * Give every label a colour. Published colours are kept; the rest get evenly
 * spread hues at one chroma, skipping the magenta band reserved for selection.
 * Parcels that share a network colour are separated in lightness only.
 */
export function assignColors(labels) {
  const hueOf = new Map();
  const perGroup = new Map();
  for (const label of labels) {
    if (label.rgb) {
      if (label.grp && labels.length > 20) {
        const seen = perGroup.get(label.grp + label.hemi) || 0;
        perGroup.set(label.grp + label.hemi, seen + 1);
        const shift = (((seen * 7) % 9) - 4) * 0.055;
        label.color = label.rgb.map(v => Math.round(shift >= 0 ? v + (255 - v) * shift : v * (1 + shift)));
      } else {
        label.color = label.rgb;
      }
      continue;
    }
    const key = homologKey(label);
    if (!hueOf.has(key)) hueOf.set(key, hueOf.size);
    const n = hueOf.get(key);
    const hue = 20 + ((n * 137.508) % 310);
    label.color = oklchToRgb(LIGHTNESS[n % LIGHTNESS.length], 0.115, hue);
  }
  return labels;
}

/** Packed 0xAABBGGRR lookup (ImageData byte order on little-endian machines). */
export function buildLut(labels, maxId) {
  const lut = new Uint32Array(maxId + 1);
  for (const label of labels) {
    const [r, g, b] = label.color;
    lut[label.id] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  return lut;
}

export const rgbCss = (rgb, alpha = 1) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;

function ramp(stops) {
  const table = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let n = 0;
    while (n < stops.length - 2 && t > stops[n + 1][0]) n++;
    const [t0, c0] = stops[n];
    const [t1, c1] = stops[n + 1];
    const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)));
    for (let c = 0; c < 3; c++) table[i * 3 + c] = Math.round(c0[c] + (c1[c] - c0[c]) * f);
  }
  return table;
}

export const COLORMAPS = {
  hot: ramp([[0, [150, 20, 10]], [0.35, [230, 60, 20]], [0.7, [250, 170, 40]], [1, [255, 245, 190]]]),
  cool: ramp([[0, [20, 60, 150]], [0.5, [40, 140, 230]], [1, [170, 240, 255]]]),
  violet: ramp([[0, [70, 40, 130]], [0.5, [150, 90, 220]], [1, [235, 205, 255]]]),
};

export const PIN_COLORS = [
  [255, 196, 61], [72, 201, 176], [129, 161, 255], [255, 138, 101], [186, 220, 88], [201, 148, 255],
  [86, 204, 242], [255, 171, 201],
];

/** Readable text colour for a filled swatch. */
export function contrastInk(rgb) {
  const [r, g, b] = rgb.map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36 ? '#10151f' : '#ffffff';
}
