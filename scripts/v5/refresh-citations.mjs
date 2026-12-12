// Manual update of public publication metadata. No local projects, user
// queries or imaging data enter the request. Write a candidate for review.
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {setTimeout as pause} from 'node:timers/promises';
import assert from 'node:assert/strict';

const read = name => JSON.parse(gunzipSync(readFileSync('public/data/v5/' + name + '.json.gz')));
const db = read('lit/studies');
const extra = Object.values(read('curated').references)
  .map(r => Number(r.pmid))
  .filter(Boolean);
const ids = [...new Set([...db.pmid, ...extra])];
const {matchedByDoi} = JSON.parse(readFileSync('data-sources/v5/citations.json'));
const queryId = n => matchedByDoi[n]?.pmid || n;
const date = new Date().toISOString().slice(0, 10);
const out = {source: 'Europe PMC', date, counts: {}, matchedByDoi};
const endpoint = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
async function request(batch) {
  const params = new URLSearchParams({
    query: 'SRC:MED AND EXT_ID:(' + batch.map(queryId).join(' OR ') + ')',
    format: 'json',
    resultType: 'lite',
    pageSize: String(batch.length),
  });
  const res = await fetch(endpoint + '?' + params, {signal: AbortSignal.timeout(60000)});
  if (!res.ok) throw Error('Europe PMC HTTP ' + res.status);
  const {resultList} = await res.json();
  const rows = new Map(resultList.result.map(r => [Number(r.pmid), r]));
  for (const id of batch) {
    const row = rows.get(queryId(id));
    assert.ok(row?.source === 'MED' && Number(row.id) === queryId(id), 'Check PMID ' + id);
    if (matchedByDoi[id]) {
      assert.equal(row.doi?.toLowerCase(), matchedByDoi[id].doi);
      assert.equal(row.doi?.toLowerCase(), db.doi[db.pmid.indexOf(id)].toLowerCase());
    }
    assert.ok(Number.isSafeInteger(row.citedByCount) && row.citedByCount >= 0, 'Missing count ' + id);
    out.counts[id] = row.citedByCount;
  }
}
for (let i = 0; i < ids.length; i += 150) {
  const batch = ids.slice(i, i + 150);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await request(batch);
      break;
    } catch (error) {
      if (attempt === 2) throw error;
      await pause(4000 * (attempt + 1));
    }
  }
  console.log(i + batch.length, '/', ids.length);
  await pause(750);
}
assert.equal(Object.keys(out.counts).length, ids.length);
mkdirSync('output', {recursive: true});
const file = 'output/citations-' + date + '.json';
writeFileSync(file, JSON.stringify(out) + '\n', {flag: 'wx'});
console.log('Candidate written to', file);
