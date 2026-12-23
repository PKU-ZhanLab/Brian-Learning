import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coordinateInput, cleanQuery} from './searchInput.js';

test('paper coordinates support explicit axes, varied spacing and multilingual clipboard text', () => {
  for (const value of [
    '−27   43\t26',
    '-27, 43, 26 mm',
    'MNI（−27，43，26）',
    'MNI坐标：[−27、43、26]',
    'MNI152: -27; 43; 26',
    'z=26, x=−27, y=43',
    '(X: -27  y: 43  z: +26)',
    '[-27 mm,43 mm,26 mm]',
  ]) {
    assert.deepEqual(coordinateInput(value), {point: [-27, 43, 26]}, value);
  }
  assert.deepEqual(coordinateInput('MNI: [+2.5,−.5,0]'), {point: [2.5, -0.5, 0]});
});

test('invalid, ambiguous, and out of range inputs do not become MNI points', () => {
  for (const term of [
    'MNI lobes',
    'MNI152',
    '10.1371/journal.pone.0117126',
    '2018-07-22',
    'BA 44/45',
    'x=1 x=2 z=3',
    '1 2 3 4',
    '[−20,3,5)',
    '1,2,,3',
    '1-2 3 4',
    '1.0.2 3 4',
    '10 20 30 cm',
    'MNI 130 0 0',
    '1, 2, 3 in Talairach',
  ]) {
    assert.equal(coordinateInput(term).point, undefined, term);
  }
  assert.deepEqual(coordinateInput('MNI lobes'), {});
  assert.deepEqual(coordinateInput('Talairach (1,2,3)'), {issue: 'space'});
  assert.deepEqual(coordinateInput('MNI (1, 2, 3, 4)'), {issue: 'format'});
  assert.deepEqual(coordinateInput('x=1 y=2 3'), {issue: 'format'});
  assert.deepEqual(coordinateInput('−120 3 0'), {issue: 'range'});
});

test('pasted PubMed and DOI identifiers route consistently without rewriting arbitrary URLs', () => {
  for (const value of [
    'PMID: 25714434',
    'PMID：25714434',
    'https://pubmed.ncbi.nlm.nih.gov/25714434/?ref=journal#figures',
    'www.ncbi.nlm.nih.gov/pubmed/25714434',
    '25714434',
  ])
    assert.equal(cleanQuery(value), '25714434');
  const doi = '10.1371/journal.pone.0117126';
  for (const value of [
    doi,
    'doi: ' + doi + '.',
    'https://doi.org/' + doi + '?utm_medium=link',
    'doi.org/' + doi,
    'https://dx.doi.org/' + doi.replace('/', '%2F'),
  ])
    assert.equal(cleanQuery(value), doi);
  for (const value of ['https://example.org/25714434', 'working memory', '10.1000/an(experiment)', 'doi.org/library'])
    assert.equal(cleanQuery(value), value);
});
