import {useState} from 'react';
import {usage, toggleUsage} from '../app/usage.js';
import {setState, useStore} from '../app/store.js';
import {atlasName, formatCount, useT} from '../app/i18n.js';
import {Dialog} from './AtlasLibrary.jsx';

const COPY = {
  zh: {
    what: '这是什么',
    whatBody: [
      'NeuroAtlas 把多套人脑图谱放进同一个标准空间，叠在同一个大脑上。点任何位置，它回答三件事：这里在各图谱里叫什么，哪些功能词与这里关联，哪些论文在这里报告过坐标。反过来，从一篇论文或一个功能词出发，也能看到它落在大脑的哪里。',
      '面向神经科学学习、教学与研究探索。计算在浏览器内完成，无需账户。影像和笔记不会上传。项目文件含原始影像，请妥善保管。',
    ],
    space: '空间与模板',
    spaceBody: [
      '内置图谱显示在 MNI152NLin6Asym 模板上。单位为毫米，x 向右、y 向前、z 向上。默认左脑在左。可在更多操作里切换左右方向。脑区定位点取接近质心的区内体素，当前十字线可以位于其他位置。',
      '同网格 ROI 直接比较。不同网格默认使用共同 1 mm 网格，标签取最近邻，球按体素中心判定。切换网格不执行配准。空间查询与文献命中使用 2 mm 网格，丢失的 ROI 不会自动补点。',
      '图谱是群体模板上的标签，不是任何一个人的解剖边界。个体差异通常有数毫米；经配准而来的图谱（AAL、AAL3）在小核团处偏差更大。',
    ],
    lit: '文献与功能解码',
    litBody: [
      '文献库是 Neurosynth 第 7 版：{studies} 篇研究、{peaks} 个坐标，由程序从论文表格中自动提取。以 Talairach 空间报告的坐标用 Lancaster 变换转到 MNI。自动提取会漏掉或误读一部分表格，也不区分激活与抑制。',
      '“功能”标签页比较两组研究：在此 ROI 内报告过坐标的，和没有报告的。某个词在前一组的摘要里出现得越多于后一组，关联 z 值越高（2×2 列联表的卡方检验，取带符号的平方根）。',
      '默认空间查询排除 1,832 篇未注明空间的研究。选择探索性估算会将它们暂按 MNI 处理。空间归属均为估算。功能词按未校正的关联 z 排序，不能当作经过多重比较校正的显著结果。',
      '功能词的全脑图沿用 Neurosynth 的关联检验：每个坐标周围 6 mm 内的体素算作被该研究“报告”；逐体素比较用到该词的研究和其余研究，再以 FDR q < 0.01 设阈值。',
      '这些都是统计关联。一个脑区与“记忆”关联，不等于它只做记忆，也不等于看到它激活就能推断出记忆过程。',
    ],
    curated: '人工整理的内容',
    curatedBody: [
      '双语词典沿用原有整理库，并增加了按问题组织的阅读专题。188 个结构中有 98 个可直接关联图谱，其余只供阅读。145 条整理记录标记研究方法与阅读范围，可能与自动检索结果重复。教学概述尚未经过独立的解剖与文献复核。',
    ],
    atlases: '图谱与许可',
    cite: '引用',
    citeBody: '使用某个图谱或文献库的结果时，请引用其原始文献。每个图谱的引用信息在图谱库中。',
    cols: ['图谱', '脑区', '许可'],
    litLicence: 'Neurosynth 数据以 ODbL 1.0 发布。',
  },
  en: {
    what: 'What this is',
    whatBody: [
      'NeuroAtlas puts many human brain atlases into one standard space and stacks them on one brain. Click anywhere and it answers three questions: what each atlas calls the place, which function terms are tied to it, and which papers report coordinates there. In the other direction, start from a paper or a function term and see where it lands on the brain.',
      'Everything is computed in your browser. There are no accounts and no server; an image you import never leaves this device.',
    ],
    space: 'Space and template',
    spaceBody: [
      'The location marker is an in-region voxel near the centre of mass. An independent cursor can point elsewhere. Identical grids compare directly. Mixed grids use 1 mm with nearest labels and voxel centres for spheres. Resampling does not register images. The 2 mm lookup grid never invents a missing label.',
      'Every atlas is in MNI152NLin6Asym space, the MNI152 template distributed with FSL. Coordinates are in millimetres: x to the right, y forwards, z up. Slices draw the left hemisphere on the left by default; switch to the radiological convention under More actions.',
      'An atlas is a set of labels on a group template, not the anatomy of any one person. Individuals differ by several millimetres, and atlases that were registered into this space (AAL, AAL3) are less exact for small nuclei.',
    ],
    lit: 'Literature and function decoding',
    litBody: [
      'The literature database is Neurosynth version 7: {studies} studies and {peaks} coordinates, extracted automatically from the tables of published papers. Coordinates reported in Talairach space are moved to MNI with the Lancaster transform. Automated extraction misses or misreads some tables and does not separate activation from deactivation.',
      'The Function tab compares two groups of studies: those that report a coordinate inside the ROI and those that do not. The more often a term appears in the abstracts of the first group than the second, the higher its association z (a chi-square test on the 2×2 table, signed square root).',
      'Spatial queries exclude 1,832 studies of unknown coordinate space by default. Exploratory mode assumes MNI for those studies. All atlas labels for peaks are approximate. Term rankings use uncorrected association scores.',
      'Whole-brain maps for a term follow the Neurosynth association test. Voxels within 6 mm of a coordinate count as reported by that study; each voxel compares studies that use the term with the rest, thresholded at FDR q < 0.01.',
      'These are statistical associations. A region tied to “memory” is not only for memory, and seeing it active does not by itself show that memory was engaged.',
    ],
    curated: 'Curated content',
    curatedBody: [
      'The bilingual dictionary is paired with new topic-based reading guides. Of 188 structures, 98 have a direct atlas match. The remaining entries support reading only. The 145 curated records may overlap with automatic search results. The teaching text has not received independent anatomical and bibliographic review.',
    ],
    atlases: 'Atlases and licences',
    cite: 'Citing',
    citeBody:
      'When you use results from an atlas or the literature database, cite the original publication. Each atlas lists its citation in the atlas library.',
    cols: ['Atlas', 'Regions', 'Licence'],
    litLicence: 'Neurosynth data are released under ODbL 1.0.',
  },
};

export default function About() {
  const t = useT();
  const [counts, refresh] = useState(usage);
  const [failed, fail] = useState(false);
  const lang = useStore(state => state.lang);
  const registry = useStore(state => state.registry);
  const copy = COPY[lang] || COPY.en;
  const fill = text =>
    text.replace('{studies}', formatCount(14371, lang)).replace('{peaks}', formatCount(507714, lang));
  return (
    <Dialog title={t('bar.about')} onClose={() => setState({panel: null})} wide>
      <div className="about">
        <h3>
          NeuroAtlas {__NEUROATLAS_VERSION__} · {copy.what}
        </h3>
        {copy.whatBody.map((text, n) => (
          <p key={n}>{text}</p>
        ))}
        <details className="disclosure">
          <summary>{lang === 'zh' ? '本机使用统计' : 'Usage on this device'}</summary>
          <p>
            {lang === 'zh'
              ? '仅在本浏览器累计操作次数，默认关闭。不会上传，也不记录坐标、文件、检索词或操作时间。'
              : 'Optional local counts. No uploads, coordinates, files, search terms or timestamps.'}
          </p>
          {counts && (
            <ul>
              {(lang === 'zh'
                ? ['脑区选择', '查看论文', '跨图谱', '分解 ROI', '膨胀表面', 'ROI 比较']
                : ['Region selections', 'Papers tab', 'Crosswalk', 'ROI parts', 'Inflation', 'Comparisons']
              ).map((name, i) => (
                <li key={i}>
                  {name} · {counts[i]}
                </li>
              ))}
            </ul>
          )}
          <button
            className="btn"
            onClick={() => {
              fail(!toggleUsage(!counts));
              refresh(usage());
            }}
          >
            {counts
              ? lang === 'zh'
                ? '关闭并清除'
                : 'Disable and clear'
              : lang === 'zh'
                ? '启用本机统计'
                : 'Enable local counts'}
          </button>
          {failed && <p role="alert">{lang === 'zh' ? '浏览器不允许本地存储' : 'Local storage unavailable'}</p>}
        </details>
        <h3>{copy.space}</h3>
        {copy.spaceBody.map((text, n) => (
          <p key={n}>{text}</p>
        ))}
        <h3>{copy.lit}</h3>
        {copy.litBody.map((text, n) => (
          <p key={n}>{fill(text)}</p>
        ))}
        <p>
          Yarkoni T, Poldrack RA, Nichols TE, Van Essen DC, Wager TD. Large-scale automated synthesis of human
          functional neuroimaging data. <i>Nat Methods</i>. 2011;8(8):665–670.{' '}
          <a href="https://doi.org/10.1038/nmeth.1635" target="_blank" rel="noreferrer">
            doi:10.1038/nmeth.1635
          </a>
          . {copy.litLicence}
        </p>
        <h3>{copy.curated}</h3>
        {copy.curatedBody.map((text, n) => (
          <p key={n}>{text}</p>
        ))}
        <h3>{copy.atlases}</h3>
        <p>{copy.citeBody}</p>
        <p className="paper-links">
          <a href={import.meta.env.BASE_URL + 'data/licenses/NOTICE-V5.md'} target="_blank" rel="noreferrer">
            {lang === 'zh' ? '数据许可说明' : 'Data notices'}
          </a>
          <a href="https://fsl.fmrib.ox.ac.uk/fsl/docs/license.html" target="_blank" rel="noreferrer">
            FSL
          </a>
          <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
            ODbL 1.0
          </a>
          <a href="https://github.com/PKU-ZhanLab/Brian-Learning" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </p>
        <table className="about-table">
          <thead>
            <tr>
              {copy.cols.map(col => (
                <th key={col} scope="col">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {registry.atlases
              .filter(atlas => !atlas.custom)
              .map(atlas => (
                <tr key={atlas.id}>
                  <th scope="row">{atlasName(atlas, lang)}</th>
                  <td className="num">{atlas.count}</td>
                  <td>{atlas.license}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
