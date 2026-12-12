import {useEffect, useState} from 'react';
import {Dialog} from './AtlasLibrary.jsx';
import {getState, setState, useStore} from '../app/store.js';
import {useCursorVisible} from '../app/hooks.js';
import {formatPoint, atlasName, useT} from '../app/i18n.js';
import {describeResult, workerInput} from '../app/comparisons.js';
import {themeOf} from '../app/theme.js';
import {canPlace, studyColor} from '../engine/reading.js';
import {isPrivateView} from '../app/url.js';
import {resolveRoi} from '../engine/roi.js';
import {saveBlob} from '../engine/export.js';
import {getStudy} from '../engine/metaClient.js';
import {loadAtlas, loadTemplate} from '../data/registry.js';
import {publications} from '../data/publications.js';
import {sliceItems, drawOverlay} from '../stage/SliceView.jsx';
import {makeFrame, renderSlice} from '../stage/sliceRender.js';
import {renderViews, hasScene} from '../stage/capture.js';
import {svgFigure, htmlReport} from '../engine/figure.js';

async function measure(s) {
  if (s.focus?.type !== 'compare' || s.pins.length < 2) return null;
  if (s.exportResult && s.exportResult.pins === s.pins && s.exportResult.sampling === s.sampling) return s.exportResult;
  const rois = s.pins.map(pin => resolveRoi(pin.type === 'sphere' ? pin : {type: 'region', ...pin}));
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('../engine/compare.worker.js', import.meta.url), {type: 'module'});
    w.onerror = () => {
      w.terminate();
      reject(Error('worker'));
    };
    w.onmessage = ({data}) => {
      w.terminate();
      if (data.error) reject(Error(data.error));
      else resolve(describeResult(rois, data, s.sampling, s.pins));
    };
    w.postMessage({rois: rois.map(workerInput), sampling: s.sampling});
  });
}

async function compose(layout, width, showCursor, labels) {
  const initial = getState();
  const slices = ['slices', 'both'].includes(layout);
  const views = {both: ['left', 'right'], surfaces: ['left', 'right', 'top', 'bottom'], current: ['current']};
  const visible = initial.layers.filter(l => l.visible && l.opacity > 0);
  const ids = visible.filter(l => l.kind === 'atlas').map(l => l.atlasId);
  if (initial.focus?.atlasId) ids.push(initial.focus.atlasId);
  for (const p of initial.pins) if (p.atlasId) ids.push(p.atlasId);
  await Promise.all([...new Set(ids)].map(loadAtlas));
  const template = slices ? await loadTemplate() : null;
  const result = await measure(initial);
  const s = getState();
  if (
    s.panel !== 'report' ||
    s.focus !== initial.focus ||
    s.cursor !== initial.cursor ||
    s.layers !== initial.layers ||
    s.pins !== initial.pins
  )
    throw Error('changed');
  if (s.pair && !s.intersection) throw Error('waiting');
  const theme = {...themeOf(s.theme), tick: themeOf('atlas').tick, tickText: themeOf('atlas').tickText},
    images = [];
  const names = {
    left: 'Left lateral',
    right: 'Right lateral',
    top: 'Superior',
    bottom: 'Inferior',
    current: s.spread ? 'Medial surfaces · cortex only' : 'Current view',
  };
  if (views[layout]) {
    const pics = renderViews(Math.round(width / (layout === 'current' ? 1 : 2)), views[layout]).map(pic => ({
      ...pic,
      label: names[pic.view],
    }));
    images.push(pics.slice(0, 2));
    if (pics.length > 2) images.push(pics.slice(2));
  }
  const roi = resolveRoi(s.focus);
  if (slices) {
    const items = sliceItems({...s, template, theme, hover: null, roi, showCursor});
    const size = Math.round(width / 600);
    const points = visible.filter(l => l.kind === 'points');
    images.push(
      ['sagittal', 'coronal', 'axial'].map((name, i) => {
        const frame = makeFrame(name, s.cursor, size, s.convention),
          canvas = document.createElement('canvas');
        canvas.width = frame.W;
        canvas.height = frame.H;
        const ctx = canvas.getContext('2d'),
          im = ctx.createImageData(frame.W, frame.H);
        renderSlice(new Uint32Array(im.data.buffer), frame, items, null);
        ctx.putImageData(im, 0, 0);
        if (labels || points.length)
          drawOverlay(ctx, frame, s.cursor, frame.W, frame.H, size * 0.7, theme, points, showCursor && labels);
        return {
          src: canvas.toDataURL(),
          width: frame.W,
          height: frame.H,
          label: ['Sagittal', 'Coronal', 'Axial'][i] + ' · ' + 'xyz'[i] + ' = ' + s.cursor[i] + ' mm',
        };
      }),
    );
  }
  const caption =
    'MNI152NLin6Asym' +
    (slices ? '    /    ' + (s.convention === 'radio' ? 'Radiological · R on left' : 'Neurological · L on left') : '') +
    (s.intersection && slices ? '    /    Purple = intersection' : '');
  const legends = [];
  const tick = x => Number(x.toPrecision(4));
  for (const layer of visible.filter(l => l.kind === 'map').slice(slices ? 0 : -2)) {
    const title = layer.id === 'map:term' ? layer.version + ' · z' : layer.title;
    legends.push({title, cmap: layer.cmap || 'hot', start: tick(layer.threshold), end: tick(layer.max)});
    if (layer.signed) legends.push({title, cmap: 'cool', start: -tick(layer.threshold), end: -tick(layer.max)});
  }
  if (s.focus?.type === 'studies' && visible.some(l => l.kind === 'points'))
    for (const [i, id] of s.focus.ids.entries()) {
      const {paper} = await getStudy(id);
      if (canPlace(paper, s.scope))
        legends.push({title: String.fromCharCode(65 + i) + ' · PMID ' + id, color: studyColor[i]});
    }
  return {images, caption, result, state: s, legends};
}
async function metadata(s, layout, showCursor) {
  const zh = s.lang === 'zh',
    refs = [],
    lines = ['MNI152NLin6Asym · mm'];
  if (s.spread && layout === 'current')
    lines.push(
      zh
        ? '左右半球呈内侧展开，仅显示皮层。坐标仍使用原始空间。'
        : 'Medial view of separated cortices. Coordinates retain their original space.',
    );
  if (showCursor && ['both', 'slices'].includes(layout))
    lines.push((zh ? '切片坐标 ' : 'Slice position ') + formatPoint(s.cursor) + ' mm');
  if (!['slices'].includes(layout))
    lines.push(
      zh
        ? '三维表面使用投影标签，最多显示上方五个图谱和两张数值图。'
        : 'Projected surface labels. The 3D view shows up to five atlases and two value maps.',
    );
  const onscreen = s.layers.filter(l => l.visible && l.opacity > 0);
  const rendered = new Set([
    ...onscreen.filter(l => l.kind === 'atlas').slice(-5),
    ...onscreen.filter(l => l.kind === 'map').slice(-2),
  ]);
  for (const layer of onscreen) {
    if (!['both', 'slices'].includes(layout) && !rendered.has(layer)) continue;
    const a = layer.atlasId && s.registry.byId.get(layer.atlasId);
    if (a) {
      lines.push(
        atlasName(a, s.lang) +
          ' · ' +
          a.id +
          ' · ' +
          (layer.mode || '') +
          ' · ' +
          Math.round(layer.opacity * 100) +
          '%',
      );
      if (a.cite) refs.push(a.cite);
      if (a.sha256) refs.push(a.id + ' · SHA-256 ' + a.sha256);
    } else if (layer.kind === 'map') {
      lines.push(
        layer.title +
          ' · ' +
          (zh ? '显示阈值为 ' : 'Display threshold ') +
          layer.threshold +
          ' · ' +
          Math.round(layer.opacity * 100) +
          '%',
      );
    }
  }
  if (s.focus?.type === 'region') {
    const a = s.registry.byId.get(s.focus.atlasId);
    lines.push(
      (zh ? '所选区域 ' : 'Selection ') + a.short + ' #' + s.focus.regionId + ' · ' + a.byId.get(s.focus.regionId).name,
    );
    if (a.cite) refs.push(a.cite);
  }
  if (s.focus?.type === 'sphere')
    lines.push((zh ? '球形区域 ' : 'Sphere ') + formatPoint(s.focus.center) + ' mm, r = ' + s.focus.radius + ' mm');
  if (s.focus?.type === 'sources') {
    const r = publications.find(r => r.id === s.focus.id);
    if (r) {
      refs.push(r.title + ' · DOI ' + r.doi, ...r.tables);
      lines.push(
        zh ? '显示的是解剖背景。原文坐标未投影。' : 'Anatomical context only. Reported coordinates are not projected.',
      );
    }
  }
  if (['studies', 'paper', 'term'].includes(s.focus?.type)) {
    refs.push('Neurosynth v7 · https://github.com/neurosynth/neurosynth-data');
    lines.push(
      s.scope === 'explore'
        ? zh
          ? '探索范围含未知空间研究，按 MNI 估算。'
          : 'Exploratory. Includes unknown spaces estimated as MNI.'
        : zh
          ? '限注明空间的研究，Talairach 经变换。'
          : 'Reported spaces only. Talairach transformed.',
    );
    if (s.focus.type === 'term') lines.push((zh ? '功能词 ' : 'Term ') + s.focus.term);
    if (s.focus.type === 'studies' || s.focus.type === 'paper') {
      if (onscreen.some(l => l.kind === 'points'))
        lines.push(
          zh
            ? '圆点表示报告的峰值，切片显示距该平面 7 mm 内的点。峰值不能用于估计激活体积。'
            : 'Dots indicate peaks. Slices show peaks within 7 mm of the plane. Peak counts cannot estimate activated volume.',
        );
      else lines.push(zh ? '当前图中没有投影峰值。' : 'No peaks are projected in this figure.');
    }
    const ids = s.focus.ids || [s.focus.study].filter(Boolean);
    for (const [n, id] of ids.entries()) {
      const {paper} = await getStudy(id);
      refs.push(
        String.fromCharCode(65 + n) +
          ' · PMID ' +
          id +
          ' · ' +
          (paper?.title || '') +
          ' · ' +
          ({U: 'unknown', M: 'MNI', T: 'Talairach'}[paper?.space] || '') +
          (canPlace(paper, s.scope) ? '' : zh ? ' · 未投影' : ' · not projected'),
      );
    }
  }
  if (s.focus?.type === 'compare') {
    for (const item of s.pins) {
      const atlas = s.registry.byId.get(item.atlasId);
      if (atlas?.cite) refs.push(atlas.cite);
    }
  }
  if (s.intersection && ['both', 'slices'].includes(layout))
    lines.push(zh ? '交集只在切片上以紫色标出。' : 'The purple intersection appears on slices only.');
  return {lines, refs};
}
function dataSvg(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
async function png(figure) {
  const img = new Image();
  img.src = dataSvg(figure.body);
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = figure.width;
  canvas.height = figure.height;
  canvas.getContext('2d').drawImage(img, 0, 0);
  return new Promise((res, rej) => canvas.toBlob(blob => (blob ? res(blob) : rej(Error('png'))), 'image/png'));
}
export function Report() {
  const t = useT(),
    lang = useStore(s => s.lang),
    zh = lang === 'zh',
    cursor = useCursorVisible();
  const local = useStore(s => isPrivateView(s));
  const [layout, choose] = useState(hasScene() ? 'both' : 'slices'),
    [width, size] = useState(2400),
    [format, kind] = useState('html');
  const [labels, label] = useState(true),
    [transparent, clear] = useState(false),
    [ink, color] = useState('#193a42');
  const [title, rename] = useState(() => {
    const s = getState();
    const r = resolveRoi(s.focus);
    return (
      r?.region?.name ||
      (s.focus?.type === 'compare'
        ? 'ROI overlap'
        : s.focus?.type === 'studies'
          ? 'Study peaks'
          : s.focus?.term || 'NeuroAtlas')
    ).slice(0, 55);
  });
  const [preview, show] = useState(null),
    [attempt, retry] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState(false);
  const close = () => setState({panel: null, exportResult: null});
  useEffect(() => {
    let alive = true;
    show(null);
    fail(false);
    compose(layout, 1200, cursor, labels).then(
      v => {
        if (alive) show(v);
      },
      () => {
        if (alive) fail(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [layout, labels, cursor, attempt]);
  const options = {title: title.trim() || 'NeuroAtlas', labels, ink, transparent};
  const save = async () => {
    wait(true);
    fail(false);
    try {
      const data = await compose(layout, width, cursor, labels);
      const figure = svgFigure({...data, ...options, width, report: format === 'html'});
      const mime = format === 'svg' ? 'image/svg+xml' : 'text/html';
      const blob =
        format === 'png'
          ? await png(figure)
          : new Blob(
              [
                format === 'svg'
                  ? figure.body
                  : htmlReport({
                      figure,
                      lang,
                      title: options.title,
                      result: data.result,
                      version: __NEUROATLAS_VERSION__,
                      ...(await metadata(data.state, layout, cursor)),
                    }),
              ],
              {type: mime + ';charset=utf-8'},
            );
      if (getState().panel === 'report') saveBlob(blob, 'NeuroAtlas-' + width + '.' + format);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  };
  return (
    <Dialog title={t('export.report')} onClose={close} wide>
      <div className="report-grid">
        <div className="plate-preview">
          {preview && (
            <img
              src={dataSvg(svgFigure({...preview, ...options, width: 1200}).body)}
              alt={zh ? '排版预览' : 'Figure preview'}
            />
          )}
          {!preview && !error && <p role="status">{t('common.loading')}</p>}
        </div>
        <div className="report-controls">
          <label>
            {zh ? '图题' : 'Figure title'}
            <input className="field" maxLength={55} value={title} onChange={e => rename(e.target.value)} />
          </label>
          <label>
            {zh ? '视图组合' : 'Layout'}
            <select className="field" value={layout} onChange={e => choose(e.target.value)}>
              {hasScene() && <option value="both">{zh ? '双侧面和三切片' : 'Lateral views and slices'}</option>}
              <option value="slices">{zh ? '三切片' : 'Orthogonal slices'}</option>
              {hasScene() && (
                <>
                  <option value="surfaces">{zh ? '左、右、上、下' : 'Left, right, top, bottom'}</option>
                  <option value="current">{zh ? '当前三维视角' : 'Current 3D view'}</option>
                </>
              )}
            </select>
          </label>
          <label>
            {zh ? '格式' : 'Format'}
            <select className="field" value={format} onChange={e => kind(e.target.value)}>
              <option value="html">{zh ? '图文报告 · HTML' : 'Illustrated report · HTML'}</option>
              <option value="png">PNG</option>
              <option value="svg">{zh ? 'SVG · 可编辑标注' : 'SVG · editable labels'}</option>
            </select>
          </label>
          <label>
            {zh ? '宽度' : 'Width'}
            <select className="field" value={width} onChange={e => size(Number(e.target.value))}>
              {[1200, 2400, 3600].map(x => (
                <option key={x} value={x}>
                  {x} px
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={labels} onChange={e => label(e.target.checked)} />
            {zh ? '标题和刻度' : 'Titles and ticks'}
          </label>
          {labels && (
            <label>
              <input type="color" value={ink} onChange={e => color(e.target.value)} />
              {zh ? '图题颜色' : 'Title colour'}
            </label>
          )}
          <label>
            <input type="checkbox" checked={transparent} onChange={e => clear(e.target.checked)} />
            {zh ? '透明背景' : 'Transparent background'}
          </label>
          {format === 'html' && (
            <p className="tab-foot">
              {zh
                ? '包含图层、来源与当前比较结果，可打印为 PDF。'
                : 'Includes layers, sources and current ROI comparison. Print to PDF.'}
            </p>
          )}
          {local && (
            <p className="notice">
              {zh
                ? '导出含当前可见的本地数据，分享前请核查。'
                : 'Visible local data will appear. Review before sharing.'}
            </p>
          )}
          {error && (
            <p className="notice" role="alert">
              {zh ? '视图未就绪或图像过大。' : 'View unavailable or too large.'}{' '}
              <button className="text-action" onClick={() => retry(attempt + 1)}>
                {t('common.retry')}
              </button>
            </p>
          )}
          <button className="btn btn-primary" disabled={!preview || busy} onClick={save}>
            {busy ? t('common.loading') : (zh ? '下载 ' : 'Download ') + format.toUpperCase()}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
