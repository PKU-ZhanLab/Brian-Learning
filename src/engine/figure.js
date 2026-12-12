import {COLORMAPS} from './colors.js';
import {spacing} from './comparison.js';
export const escapeText = value =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, '')
    .replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const fmt = n => (n == null ? '—' : Number(n.toFixed(4)).toString());
const row = (values, tag = 'td') =>
  '<tr>' + values.map(v => '<' + tag + '>' + escapeText(v) + '</' + tag + '>').join('') + '</tr>';

export function roiTable(result, zh) {
  if (!result) return '';
  const titles = result.inputs.map(r => r.id + ' · ' + (zh ? r.zh : r.name));
  const hdr = zh
    ? ['感兴趣区', '标识', '原始体积 (mm³)', '采样体积 (mm³)']
    : ['Region', 'Key', 'Source (mm³)', 'Sampled (mm³)'];
  const grid = spacing(result.grid).map(fmt).join(' × ') + ' mm';
  const method =
    result.method === 'source'
      ? zh
        ? '共同原始网格'
        : 'Shared source grid'
      : zh
        ? '标签最近邻重采样，球按体素中心判定'
        : 'Nearest labels and voxel-centre sphere inclusion';
  return (
    '<h2>' +
    (zh ? '空间重叠' : 'Spatial overlap') +
    '</h2><p>' +
    escapeText(result.reference) +
    ' · ' +
    grid +
    ' · ' +
    method +
    '</p><table>' +
    row(hdr, 'th') +
    result.inputs.map((r, i) => row([titles[i], r.key, fmt(r.sourceMm3), fmt(r.sampledMm3)])).join('') +
    '</table><table>' +
    row(zh ? ['配对', '交集 (mm³)', 'Dice', 'Jaccard'] : ['Pair', 'Intersection (mm³)', 'Dice', 'Jaccard'], 'th') +
    result.pairs
      .map(p =>
        row([result.inputs[p.i].id + ' ∩ ' + result.inputs[p.j].id, fmt(p.sharedMm3), fmt(p.dice), fmt(p.jaccard)]),
      )
      .join('') +
    '</table><p>' +
    (zh
      ? '— 表示某个区域在采样时消失。交集为零表示两区都被采到且不重叠。'
      : '— indicates an empty sampled mask. Zero means both regions were sampled but did not overlap.') +
    '</p>'
  );
}

export function svgFigure({images, width, title, caption, ink, transparent, labels, legends = [], report = false}) {
  if (!/^#[\da-f]{6}$/i.test(ink)) throw Error('invalid-ink');
  const scale = width / 1200,
    pad = 35 * scale;
  const parts = [];
  const add = (y, size, text, x = pad, center = false) =>
    parts.push(
      '<text x="' +
        x +
        '" y="' +
        y +
        '" fill="' +
        ink +
        '" font-size="' +
        size * scale +
        '" font-family="Arial, sans-serif" text-anchor="' +
        (center ? 'middle' : 'start') +
        '">' +
        escapeText(text) +
        '</text>',
    );
  let y = pad;
  if (labels && !report) {
    add(y + 19 * scale, Math.min(26, 1050 / Math.max(title.length, 1)), title);
    y += 57 * scale;
  }
  for (const line of images) {
    const cell = (width - 2 * pad) / line.length,
      cap = (line[0].view ? 390 : 344) * scale;
    const height = cell * 0.91;
    const h = Math.min(cap, height);
    for (let i = 0; i < line.length; i++) {
      const pic = line[i];
      if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(pic.src)) throw Error('invalid-image');
      const w = Math.min(cell - 18 * scale, (h * pic.width) / pic.height),
        ih = (w * pic.height) / pic.width;
      const mid = pad + cell * (i + 0.5);
      parts.push(
        '<image x="' +
          (mid - w / 2) +
          '" y="' +
          (y + (h - ih) / 2) +
          '" width="' +
          w +
          '" height="' +
          ih +
          '" href="' +
          pic.src +
          '"/>',
      );
      if (labels) add(y + h + 25 * scale, 18, pic.label, mid, true);
    }
    y += h + (labels ? 57 : 12) * scale;
  }
  if (labels)
    for (const [i, item] of legends.entries()) {
      const top = y - 8 * scale;
      if (item.color) {
        if (!/^#[0-9a-f]{6}$/i.test(item.color)) throw Error('invalid-color');
        parts.push(
          '<circle cx="' + (pad + 9 * scale) + '" cy="' + top + '" r="' + 8 * scale + '" fill="' + item.color + '"/>',
        );
        add(top + 6 * scale, 17, item.title, pad + 30 * scale);
      } else {
        const ramp = COLORMAPS[item.cmap] || COLORMAPS.hot;
        const stops = Array.from({length: 33}, (_, k) => {
          const offset = Math.round((k / 32) * 255) * 3;
          return '<stop offset="' + k / 32 + '" stop-color="rgb(' + ramp.slice(offset, offset + 3).join(',') + ')"/>';
        });
        parts.push(
          '<defs><linearGradient id="scale' +
            i +
            '">' +
            stops.join('') +
            '</linearGradient></defs>' +
            '<rect x="' +
            width * 0.45 +
            '" y="' +
            (top - 7 * scale) +
            '" width="' +
            width * 0.36 +
            '" height="' +
            14 * scale +
            '" fill="url(#scale' +
            i +
            ')"/>',
        );
        add(top + 6 * scale, 17, item.title.slice(0, 31));
        add(top + 6 * scale, 17, String(item.start), width * 0.375);
        add(top + 6 * scale, 17, String(item.end), width * 0.825);
      }
      y += 33 * scale;
    }
  if (labels) {
    add(y + 12 * scale, 16, caption);
    y += 31 * scale;
  }
  const heightPx = Math.round(y + 0.5 * pad);
  return {
    width,
    height: heightPx,
    body:
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width +
      '" height="' +
      heightPx +
      '" viewBox="0 0 ' +
      width +
      ' ' +
      heightPx +
      '" role="img" aria-label="' +
      escapeText(title) +
      '">' +
      (transparent ? '' : '<rect width="100%" height="100%" fill="#fff"/>') +
      parts.join('') +
      '</svg>',
  };
}

export function htmlReport({figure, lang, title, lines, refs, result, version}) {
  const zh = lang === 'zh';
  const list = items => '<ul>' + items.map(t => '<li>' + escapeText(t) + '</li>').join('') + '</ul>';
  return (
    '<!doctype html><html lang="' +
    (zh ? 'zh-CN' : 'en') +
    '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><title>' +
    escapeText(title) +
    '</title><style>body{margin:auto;padding:4%;max-width:960px;color:#193234;font:16px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}header{color:#176553;font-weight:600}h1,h2{font-family:Georgia,serif;line-height:1.24}svg{display:block;width:100%;height:auto;max-height:86vh;margin:1.2em auto}li{margin-bottom:7px}table{width:100%;margin:1.4em 0;border-collapse:collapse;text-align:left;font-size:14px}th,td{padding:7px;border-bottom:1px solid #bdcfc8}footer{margin:1em 0;font-size:14px;color:#4d6161}@media print{svg,table{break-inside:avoid}svg{max-height:50vh}}</style><header>NeuroAtlas ' +
    escapeText(version) +
    ' · ' +
    new Date().toLocaleDateString(zh ? 'zh-CN' : 'en-GB') +
    '</header><h1>' +
    escapeText(title) +
    '</h1>' +
    figure.body +
    '<h2>' +
    (zh ? '图层与方法' : 'Layers and methods') +
    '</h2>' +
    list(lines) +
    roiTable(result, zh) +
    (refs.length ? '<h2>' + (zh ? '来源' : 'Sources') + '</h2>' + list([...new Set(refs)]) : '') +
    '<footer>' +
    (zh
      ? '供非商业教学与研究探索。图谱的空间重叠不能证明功能相同。'
      : 'Non-commercial teaching and exploratory research. Atlas overlap does not establish equivalent function.') +
    '</footer></html>'
  );
}
