// Canvas and WebGL cannot read CSS variables per pixel; these mirror tokens.css.
//
// Two lights on one subject, after Monet's series paintings. Nothing is black:
// shadows on the brain and in the slices lean violet, light leans warm.
export const THEMES = ['atlas', 'giverny', 'soleil'];
export const DEFAULT_THEME = 'atlas';

export const THEME = {
  atlas: {
    meta: '#f9faf8',
    rose: [194, 63, 37],
    sun: [213, 88, 22],
    ink: [25, 48, 49],
    hover: [12, 63, 65],
    tick: 'rgba(36,65,64,.35)',
    tickText: 'rgba(36,65,64,.8)',
    cortex: [0.9, 0.9, 0.88],
    sulcus: [0.56, 0.59, 0.61],
    light: [1.04, 1.025, 0.995],
    shadow: [0.28, 0.34, 0.38],
    bounce: [0.14, 0.18, 0.22],
    sky: 0xfffcf4,
    earth: 0x65757b,
    key: 0xfffaf0,
    template: [
      [14, 25, 32],
      [122, 137, 144],
      [253, 252, 246],
    ],
  },
  giverny: {
    meta: '#f5f4f8',
    rose: [200, 66, 116],
    sun: [224, 123, 40],
    ink: [42, 39, 80],
    hover: [42, 39, 80],
    tick: 'rgba(42, 39, 80, 0.42)',
    tickText: 'rgba(42, 39, 80, 0.66)',
    // Bare cortex: pearl on the crowns, violet in the sulci.
    cortex: [0.87, 0.85, 0.91],
    sulcus: [0.6, 0.57, 0.74],
    // Multiplied into a surface: warm where the light falls, violet where it does not.
    light: [1.06, 1.0, 0.92],
    shadow: [0.4, 0.38, 0.64],
    // Sky light reflected into shadows, and the 3D lights themselves.
    bounce: [0.15, 0.14, 0.36],
    sky: 0xfff6e8,
    earth: 0x6a6299,
    key: 0xfff1de,
    // T1 template from deep violet through lilac grey to warm lead white.
    template: [
      [34, 30, 70],
      [126, 120, 160],
      [251, 245, 232],
    ],
    // The pond: mist, water, lily pads, a little rose light.
    ground: {
      base: [207, 217, 233],
      top: [228, 231, 243],
      bottom: [178, 197, 222],
      strokes: [
        [186, 202, 234],
        [212, 198, 234],
        [234, 210, 226],
        [178, 214, 204],
        [166, 190, 226],
        [204, 224, 196],
        [238, 228, 204],
        [180, 180, 228],
      ],
      // Lily pads, deep water and the odd flower.
      deep: [
        [110, 164, 146],
        [146, 144, 208],
        [104, 146, 198],
        [156, 186, 120],
        [226, 146, 176],
      ],
      strength: 1,
    },
  },
  soleil: {
    meta: '#232d40',
    rose: [242, 123, 166],
    sun: [240, 138, 60],
    ink: [236, 231, 239],
    hover: [255, 248, 236],
    tick: 'rgba(236, 231, 239, 0.46)',
    tickText: 'rgba(236, 231, 239, 0.64)',
    cortex: [0.82, 0.81, 0.88],
    sulcus: [0.46, 0.47, 0.64],
    light: [1.04, 0.97, 0.9],
    shadow: [0.34, 0.37, 0.6],
    bounce: [0.12, 0.15, 0.3],
    sky: 0xffeedd,
    earth: 0x3c4a70,
    key: 0xffe6cc,
    template: [
      [24, 30, 54],
      [112, 120, 156],
      [246, 236, 220],
    ],
    ground: {
      base: [52, 67, 90],
      top: [70, 84, 104],
      bottom: [38, 50, 72],
      strokes: [
        [74, 92, 116],
        [88, 98, 122],
        [60, 80, 104],
        [96, 108, 128],
        [66, 74, 108],
        [82, 100, 110],
        [104, 104, 128],
        [58, 70, 96],
      ],
      // A few warm reflections of the sun on the water.
      deep: [
        [214, 120, 64],
        [190, 104, 76],
        [120, 96, 112],
        [80, 104, 120],
      ],
      strength: 0.9,
    },
  },
};

export const themeOf = name => THEME[name] || THEME[DEFAULT_THEME];
