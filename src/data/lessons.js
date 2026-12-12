// A lesson links to specific labels or to a fixed source record. Never use a
// reading reference as a mask, or a literature peak as a tract endpoint.
const region = (atlasId, regionId, zh, en, tab = 'notes') => ({atlasId, regionId, text: [zh, en], tab});
const paper = (source, zh, en) => ({source, text: [zh, en]});
const pick = (atlasId, regionId, zh, en) => ({atlasId, regionId, hint: [zh, en]});
export const lessons = [
  {
    id: 'movement',
    title: ['中央沟两侧', 'On either side of the central sulcus'],
    topic: ['运动与感觉', 'Movement & sensation'],
    steps: [
      region(
        'dk',
        23,
        '在外侧面找到左中央前回。转动大脑，沿中央沟向下看，再在切片核对高亮边界。',
        'Find the left precentral gyrus on the lateral surface. Rotate the brain and follow the highlighted boundary on the slices.',
      ),
      region(
        'dk',
        21,
        '现在来到中央沟后方。对照两侧脑回的功能说明，注意“运动”和“感觉”是怎样区分的。',
        'Move behind the central sulcus. Compare the two gyri and look for the distinction between movement and sensation.',
      ),
      region(
        'juelich',
        47,
        '这是按细胞构筑定义的 BA4a。打开跨图谱结果，找出与它相交的 DK 脑回。',
        'This is area 4a in a cytoarchitectonic atlas. In Across atlases, identify the overlapping DK gyrus.',
        'overlap',
      ),
    ],
    pick: pick('dk', 23, '在左半球点选中央前回。', 'Select the left precentral gyrus.'),
    question: [
      'BA4a 与中央前回存在交集，能说明什么？',
      'What does an intersection between area 4a and the precentral gyrus tell us?',
    ],
    answers: [
      ['两者完全相同', 'The regions are identical'],
      ['在指定网格上共享部分体素', 'Some voxels are shared on the chosen grid'],
      ['功能一定相同', 'Their functions must be identical'],
    ],
    right: 1,
    why: [
      '脑回和细胞构筑区按不同标准划分。交叠指标描述空间关系。',
      'Gyri and cytoarchitectonic areas use different definitions. Overlap measures their spatial relation.',
    ],
  },
  {
    id: 'memory',
    title: ['在深部寻找海马', 'Finding the hippocampus'],
    topic: ['记忆与证据', 'Memory & evidence'],
    steps: [
      region(
        'ho-sub',
        9,
        '在透视模式下看左海马的位置。切换到冠状切片，寻找它与邻近结构的边界。',
        'Find the left hippocampus through the translucent cortex. Trace its boundary on the coronal slice.',
      ),
      region(
        'ho-sub',
        10,
        '这是同侧杏仁核。回看前一步，比较两个结构的位置和轮廓。',
        'Here is the amygdala on the same side. Step back and compare the locations and shapes.',
      ),
      region(
        'ho-sub',
        9,
        '打开一条整理记录，核对研究方法与局限，再看按峰值检索的论文。两类证据各能回答什么？',
        'Open a curated record and check its method and limits. Compare it with papers matched by peaks.',
        'papers',
      ),
    ],
    pick: pick('ho-sub', 19, '改到另一侧，找到右海马。', 'Find the hippocampus in the right hemisphere.'),
    question: [
      '一篇论文有峰值落在左海马，最稳妥的结论是？',
      'A paper has a peak in the left hippocampus. What is directly supported?',
    ],
    answers: [
      ['报告的位置落在当前模板标签内', 'The location falls within this template label'],
      ['整个海马都被激活', 'The entire hippocampus was active'],
      ['海马只参与记忆', 'The hippocampus serves memory alone'],
    ],
    right: 0,
    why: [
      '峰值提供位置线索。解释功能仍需阅读任务、对照和统计方法。',
      'Peaks locate findings. Read the task, contrasts and statistical methods to interpret them.',
    ],
  },
  {
    id: 'face',
    title: ['梭状回与面孔识别', 'Faces and the fusiform gyrus'],
    topic: ['原表与统计校正', 'Tables & correction'],
    steps: [
      region(
        'dk',
        40,
        '从下方观察右梭状回。图谱显示的是整个脑回，实验中定义的 FFA 边界还要查原文。',
        'View the right fusiform gyrus from below. This anatomical label spans a gyrus. Check the paper for its definition of FFA.',
        'papers',
      ),
      paper(
        'axelrod2015-rffa',
        '查看原表 1 和 2，找到右侧 FFA 的结果。留意主分析中使用的体素数和多重比较校正。',
        'Check Tables 1 and 2 for the right FFA result. Note voxel count and correction for multiple comparisons.',
      ),
      paper(
        'axelrod2015-lffa',
        '对比同一篇文章的左侧结果。注意未校正和校正后结论是否一致。',
        'Compare the left FFA in the same paper. Does the conclusion survive correction?',
      ),
    ],
    pick: pick(
      'dk',
      40,
      '定位右梭状回，作为理解 FFA 的解剖背景。',
      'Locate the right fusiform gyrus as anatomical context for FFA.',
    ),
    question: [
      '这篇研究的 20 体素主分析中，哪侧 FFA 的身份解码通过了 12 个 ROI 的校正？',
      'Which FFA result survived correction across 12 ROIs in the 20-voxel analysis?',
    ],
    answers: [
      ['双侧', 'Both'],
      ['仅左侧', 'Left only'],
      ['仅右侧', 'Right only'],
    ],
    right: 2,
    why: [
      '右侧通过 Bonferroni 校正，左侧只在未校正时高于随机水平。比较两侧差异还需要直接检验。',
      'Only the right survived Bonferroni correction. A difference between sides would require a direct statistical test.',
    ],
  },
  {
    id: 'tract',
    title: ['皮质脊髓束的两种画法', 'Two views of the corticospinal tract'],
    topic: ['白质与投射', 'White matter & projections'],
    steps: [
      region(
        'jhu-tracts',
        3,
        '沿切片观察左皮质脊髓束。你看到的是群体纤维追踪图谱在阈值下保留的核心。',
        'Follow the left corticospinal tract in the slices. This is the thresholded core from a group tractography atlas.',
      ),
      region(
        'jhu-labels',
        8,
        '同一名称换成了 JHU 白质分区。打开跨图谱，检查它和纤维束核心覆盖范围的差别。',
        'Switch to the JHU white matter label. Compare its extent with the tractography core in Across atlases.',
        'overlap',
      ),
      region(
        'thalamus',
        1,
        '这里高亮的是按运动皮层连接划分的丘脑区域。图谱名称描述连接靶区，解读时先核对图谱。',
        'Here the thalamus is partitioned by connectivity to cortical targets. Check the atlas before interpreting this label.',
        'overlap',
      ),
    ],
    pick: pick(
      'jhu-tracts',
      3,
      '在 JHU 纤维束图谱中找出左皮质脊髓束。',
      'Find the left corticospinal tract in JHU tracts.',
    ),
    question: ['这些图谱能直接提供哪项信息？', 'Which information is directly available from these atlases?'],
    answers: [
      ['个人神经信号传递速度', 'Individual signal velocity'],
      ['模板上的白质分区范围', 'White matter label extent on the template'],
      ['两个人的连接强度差', 'Connectivity differences between individuals'],
    ],
    right: 1,
    why: [
      '群体白质分区描述模板范围。显示结果受阈值和图谱定义影响。',
      'A group label describes template anatomy. Its extent depends on thresholds and atlas definitions.',
    ],
  },
  {
    id: 'visual',
    title: ['视觉皮层与功能网络', 'Visual cortex and networks'],
    topic: ['结构与网络', 'Anatomy & networks'],
    steps: [
      region(
        'dk',
        20,
        '先看左距状沟周围皮层。在切片和解剖说明中定位这一区域。',
        'Find the left pericalcarine cortex using the slices and the anatomical description.',
      ),
      region(
        'yeo7',
        1,
        '切换到静息态视觉网络。查看它在解剖图谱中覆盖的多个脑回。',
        'Open the resting-state visual network. Find the different gyri it covers in anatomical atlases.',
        'overlap',
      ),
      region(
        'yeo7',
        2,
        '再对照躯体运动网络。这里的分区来自静息态数据，点开功能词查看另一类证据。',
        'Compare the somatomotor network. These parcels come from resting-state data. Inspect functional terms for a different kind of evidence.',
        'function',
      ),
    ],
    pick: pick('yeo7', 1, '在七网络图谱中找出视觉网络。', 'Find the visual network in Yeo 7.'),
    question: ['Yeo 七网络的划分依据是什么？', 'What defined the Yeo seven networks?'],
    answers: [
      ['静息态功能连接模式', 'Resting-state functional connectivity'],
      ['脑回的外形', 'Gyral shape'],
      ['当前文献的报告次数', 'Peak counts in the current papers'],
    ],
    right: 0,
    why: [
      '网络分区与文献功能词来自不同数据。网络标签本身不表明信号传递方向。',
      'The parcellation and literature terms come from different data. Network labels alone give no direction of transmission.',
    ],
  },
  {
    id: 'inhibition',
    title: ['读懂实验坐标', 'Reading reported coordinates'],
    topic: ['任务与方法', 'Tasks & methods'],
    steps: [
      paper(
        'schaum2021-meg-stop',
        '查看表 1。先确认研究比较了哪两个条件，以及 β 源功率的坐标代表什么。',
        'In Table 1, identify the conditions compared and what the beta source power coordinates represent.',
      ),
      paper(
        'bosco2008-tms-protocol1',
        '这篇研究报告的是刺激位置的组均值。和上一步的 MEG 源定位相比，两种坐标有什么不同？',
        'Here the authors report group means of stimulation locations. How do those differ from MEG source estimates?',
      ),
      region(
        'dk',
        17,
        '这是一个解剖标签。对照原文位置的说明，练习区分解剖背景和实验定位。',
        'This is an anatomical label. Return to the reported locations and distinguish anatomical context from experimental localization.',
      ),
    ],
    pick: pick('dk', 17, '找到左额下回盖部。', 'Find the left pars opercularis.'),
    question: [
      '论文只写 MNI 而未注明模板变体，应该如何处理？',
      'A paper states MNI without a template variant. What can you safely do?',
    ],
    answers: [
      ['当作个体脑区', 'Identify an individual structure'],
      ['直接赋予当前图谱标签', 'Assign a label in this atlas directly'],
      ['保留原坐标，说明空间限制', 'Keep the coordinates and report the limitation'],
    ],
    right: 2,
    why: [
      '原表坐标、投影后的坐标和图谱标签应分别保留来源。',
      'Reported positions, transformed coordinates and atlas labels need their own provenance.',
    ],
  },
];
export const lessonById = id => lessons.find(x => x.id === id);
export const stepCount = c => c.steps.length + 2;
