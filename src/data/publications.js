// Four fixed findings from three papers. These links are reading references,
// not new co-registration claims. The versioned pages preserve source locators.
export const publications = [
  {
    id: 'axelrod2015-rffa',
    title: 'Axelrod & Yovel · 2015',
    method: 'fMRI',
    doi: '10.1371/journal.pone.0117126',
    pmid: '25714434',
    finding: [
      '在 20 个体素的主分析中，右侧 FFA 的身份解码高于随机水平，通过了 12 个 ROI 的 Bonferroni 校正。',
      'Right FFA decoding exceeded chance after Bonferroni correction across 12 ROIs in the primary 20-voxel analysis.',
    ],
    reported: [['Right FFA', 39, -52, -16]],
    context: ['右梭状回', 'Right fusiform gyrus', 40],
    label: ['右侧 FFA 的面孔身份解码', 'Face identity decoding in right FFA'],
    tags: 'right fusiform gyrus faces face 右梭状回 面孔',
    tables: ['https://doi.org/10.1371/journal.pone.0117126.t001', 'https://doi.org/10.1371/journal.pone.0117126.t002'],
  },
  {
    id: 'axelrod2015-lffa',
    title: 'Axelrod & Yovel · 2015',
    method: 'fMRI',
    doi: '10.1371/journal.pone.0117126',
    pmid: '25714434',
    finding: [
      '同一分析中，左侧 FFA 的身份解码在未校正时高于随机水平，未通过 12 个 ROI 的校正。',
      'Left FFA decoding exceeded chance before correction but did not survive correction across 12 ROIs.',
    ],
    reported: [['Left FFA', -41, -53, -18]],
    context: ['左梭状回', 'Left fusiform gyrus', 6],
    label: ['左侧 FFA 的面孔身份解码', 'Face identity decoding in left FFA'],
    tags: 'left fusiform gyrus faces face 左梭状回 面孔',
    tables: ['https://doi.org/10.1371/journal.pone.0117126.t001', 'https://doi.org/10.1371/journal.pone.0117126.t002'],
  },
  {
    id: 'schaum2021-meg-stop',
    title: 'Schaum et al. · 2021',
    method: 'MEG',
    doi: '10.7554/eLife.61679',
    pmid: '33755019',
    finding: [
      '与注意捕获后继续反应相比，成功停止时右额下回等区域的 β 源功率更高。表 1 列出下列皮层峰值。',
      'Successful stopping showed greater beta source power in right inferior frontal and related areas than continuing after attentional capture. Peaks are from Table 1.',
    ],
    reported: [
      ['rIFG BA44/45', 50, 20, 20],
      ['lIFG BA44/45', -50, 10, 20],
      ['Left anterior insula / IFG', -40, 30, 0],
      ['pre-SMA', 0, 20, 60],
    ],
    label: ['停止反应与 β 振荡', 'Response inhibition and beta oscillations'],
    tags: 'pre-SMA rIFG motor inhibition stop beta 运动抑制 停止信号',
    tables: ['https://elifesciences.org/articles/61679#table1'],
  },
  {
    id: 'bosco2008-tms-protocol1',
    title: 'Bosco et al. · 2008',
    method: 'TMS',
    doi: '10.1523/JNEUROSCI.2869-08.2008',
    pmid: '19005072',
    finding: [
      '协议 1 通过右侧 TPJ 或 hMT/V5+ 的 rTMS 研究下落目标的拦截时机。坐标为实际刺激点的组均值。',
      'Protocol 1 used right TPJ or hMT/V5+ rTMS to study interception timing. The coordinates are group means of stimulation sites.',
    ],
    reported: [
      ['Right TPJ', 65, -36.6, 30.1],
      ['Right hMT/V5+', 55, -67.8, 1.8],
    ],
    label: ['拦截时机与 TPJ、MT/V5+ 刺激', 'Timing interception with TPJ and MT/V5+ stimulation'],
    tags: 'motion timing visual 时间 运动 视觉 刺激',
    tables: ['https://www.jneurosci.org/content/28/46/12071#T1'],
  },
];
export function recordUrl(record, lang) {
  return (
    import.meta.env.BASE_URL + 'results/' + record.id + '/2026-10-30.1/index' + (lang === 'en' ? '.en' : '') + '.html'
  );
}
export function findRecords(text) {
  const q = text.trim().toLowerCase();
  if (q.length < 2) return [];
  return publications.filter(r =>
    [r.title, r.doi, r.pmid, r.method, r.tags, ...r.label].join(' ').toLowerCase().includes(q),
  );
}
