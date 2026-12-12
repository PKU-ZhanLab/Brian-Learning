// Exact matches in the existing per-study Neurosynth term index. One
// paper may cover multiple topics but is counted once within each topic.
export const functions = [
  [
    'motor',
    '运动',
    'Movement',
    ['motor', 'motor control', 'motor imagery', 'visuomotor', 'sensorimotor', 'movement', 'movements'],
  ],
  ['working', '工作记忆', 'Working memory', ['working memory', 'memory wm', 'memory load']],
  [
    'control',
    '执行控制',
    'Executive control',
    [
      'cognitive control',
      'executive',
      'executive function',
      'executive control',
      'response inhibition',
      'conflict',
      'monitoring',
      'executive functions',
    ],
  ],
  [
    'attention',
    '注意',
    'Attention',
    [
      'attention',
      'attentional',
      'orienting',
      'selective attention',
      'spatial attention',
      'attentional control',
      'visual attention',
    ],
  ],
  [
    'face',
    '面孔',
    'Faces',
    ['face', 'faces', 'face recognition', 'fusiform face', 'face ffa', 'fearful faces', 'emotional faces'],
  ],
  [
    'visual',
    '视觉',
    'Vision',
    ['visual', 'visual perception', 'visual motion', 'object recognition', 'visual cortex', 'visual field'],
  ],
  [
    'memory',
    '记忆',
    'Memory',
    [
      'memory',
      'episodic memory',
      'autobiographical memory',
      'memory retrieval',
      'memory encoding',
      'recognition memory',
      'semantic memory',
    ],
  ],
  [
    'language',
    '语言',
    'Language',
    [
      'language',
      'speech',
      'semantic',
      'semantics',
      'phonological',
      'word recognition',
      'lexical',
      'language comprehension',
    ],
  ],
  ['auditory', '听觉', 'Hearing', ['auditory', 'auditory cortex', 'listening', 'sounds', 'auditory stimuli']],
  [
    'social',
    '社会认知',
    'Social cognition',
    ['social', 'social cognition', 'mentalizing', 'theory mind', 'empathy', 'social interaction'],
  ],
  [
    'limbic',
    '情绪',
    'Emotion',
    ['emotion', 'emotional', 'emotions', 'fear', 'affective', 'emotion regulation', 'fearful faces'],
  ],
  [
    'reward',
    '奖赏与价值',
    'Reward & value',
    ['reward', 'rewards', 'rewarding', 'monetary reward', 'value', 'reward anticipation'],
  ],
  ['decision', '决策', 'Decision making', ['decision', 'decisions', 'decision making', 'choice']],
  ['learning', '学习', 'Learning', ['learning', 'reinforcement learning', 'learning task']],
  ['dmn', '默认网络', 'Default mode', ['default mode', 'default network']],
  [
    'spatial',
    '空间与导航',
    'Space & navigation',
    ['navigation', 'visuospatial', 'spatial information', 'spatial attention'],
  ],
  ['touch', '躯体感觉', 'Somatosensation', ['somatosensory', 'tactile', 'somatosensory cortex']],
  ['pain', '疼痛', 'Pain', ['pain', 'painful', 'chronic pain']],
];
export const topicName = (id, lang) => functions.find(f => f[0] === id)?.[lang === 'zh' ? 1 : 2] || id;
export const studyTag = (paper, id) =>
  paper.topics.includes(id) ||
  (id === 'working' &&
    (paper.id === 'dubois2006' ||
      paper.id === 'goldmanrakic1995' ||
      paper.id === 'paulesu1993' ||
      ['pm25251486', 'pm15846822', 'pm22178808'].includes(paper.id)));
// Prefer explicit mentions over a large number of coordinates. A title
// match is a retrieval hint, not a claim about the paper's main finding.
const normalize = s =>
  ' ' +
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() +
  ' ';
export function titleRelevance(titles, ids, words, name = '') {
  const region = normalize(name.replace(/^(left|right) /i, ''));
  const cues = words.map(normalize);
  const ranks = new Map();
  for (const i of ids) {
    const title = normalize(titles[i]);
    const area = region.length >= 6 && title.includes(region);
    const task = cues.some(word => title.includes(word));
    ranks.set(i, Number(area) + 2 * Number(task));
  }
  return ranks;
}
export function indexFunctions(db) {
  const byTerm = new Uint32Array(db.terms.length);
  functions.forEach(([, , , words], i) => {
    for (const word of words) {
      const key = db.termIndex.get(word);
      if (key !== undefined) byTerm[key] |= 1 << i;
    }
  });
  const tags = new Uint32Array(db.studyCount);
  for (let s = 0; s < db.studyCount; s++) {
    for (let n = db.termOffsetsByStudy[s]; n < db.termOffsetsByStudy[s + 1]; n++) tags[s] |= byTerm[db.termsByStudy[n]];
  }
  return tags;
}
export function countFunctions(tags, hits) {
  const totals = functions.map(() => 0);
  for (let s = 0; s < hits.length; s++) {
    if (!hits[s]) continue;
    for (let bits = tags[s]; bits; bits &= bits - 1) totals[31 - Math.clz32(bits & -bits)]++;
  }
  return Object.fromEntries(
    functions
      .map(([name], i) => [name, totals[i]])
      .filter(([, n]) => n)
      .sort((a, b) => b[1] - a[1]),
  );
}
export const functionBit = id => {
  const i = functions.findIndex(row => row[0] === id);
  return i < 0 ? 0 : 1 << i;
};
export function compareStudies(a, b, sort, meta, citations, hits, ranks) {
  const pubA = meta.pmid[a],
    pubB = meta.pmid[b],
    y = meta.year[b] - meta.year[a];
  if (sort === 'relevant' && ranks && ranks.get(a) !== ranks.get(b)) return ranks.get(b) - ranks.get(a);
  if (sort === 'citations' || sort === 'relevant')
    return (citations[pubB] ?? -1) - (citations[pubA] ?? -1) || y || pubA - pubB;
  if (sort === 'peaks' && hits) return hits[b] - hits[a] || y || pubA - pubB;
  return (sort === 'oldest' ? -y : y) || pubA - pubB;
}
export const eraMatches = (year, era) =>
  !era || (era === 'early' ? year > 0 && year < 2000 : era === '2000s' ? year >= 2000 && year < 2010 : year >= 2010);
