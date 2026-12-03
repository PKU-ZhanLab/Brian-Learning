// Canvas and WebGL cannot read CSS variables per pixel; these mirror tokens.css.
export const THEME = {
  lightbox: {
    stage: [12, 20, 34],
    eosin: [255, 95, 162],
    golgi: [245, 185, 66],
    ink: [233, 237, 244],
    hover: [255, 255, 255],
    tick: 'rgba(233, 237, 244, 0.46)',
    tickText: 'rgba(233, 237, 244, 0.62)',
    cortex: [0.78, 0.8, 0.84],
    sulcus: [0.36, 0.39, 0.45],
  },
  print: {
    stage: [255, 255, 255],
    eosin: [212, 24, 108],
    golgi: [176, 106, 0],
    ink: [21, 28, 43],
    hover: [21, 28, 43],
    tick: 'rgba(21, 28, 43, 0.42)',
    tickText: 'rgba(21, 28, 43, 0.62)',
    cortex: [0.9, 0.91, 0.93],
    sulcus: [0.58, 0.6, 0.65],
  },
};
