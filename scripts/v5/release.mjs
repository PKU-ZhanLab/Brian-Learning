// Produce a static Pages artifact with reproducible provenance. Deployment is
// deliberately separate: verify the exact archive before publishing it.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {writeFileSync, readFileSync, readdirSync, mkdirSync, statSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';
import {build} from 'vite';
import {classicRevision} from './classic.mjs';

const app = JSON.parse(readFileSync('package.json'));
const out = resolve('dist-public');
const domain = process.env.PAGES_DOMAIN?.trim().toLowerCase();
if (domain)
  assert.ok(
    domain.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain),
    'PAGES_DOMAIN expects a hostname',
  );
const base = domain ? '/' : '/Brian-Learning/';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, {encoding: 'utf8'}).trim();
const read = path => readFileSync(join(out, path));
const save = (path, data) => {
  const file = join(out, path);
  mkdirSync(join(file, '..'), {recursive: true});
  writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 2) + '\n');
};
function source() {
  return {
    schema: 'neuroatlas-build-source-v1',
    version: app.version,
    originCommit: git('rev-parse', 'HEAD'),
    tree: git('rev-parse', 'HEAD^{tree}'),
    classic: classicRevision,
    base,
    clean: !git('status', '--porcelain'),
  };
}
const manifest = () => {
  const files = {};
  for (const f of readdirSync(out, {recursive: true}).sort()) {
    const name = f.replaceAll('\\', '/');
    if (name === 'build-files.json') continue;
    const file = join(out, f);
    if (!statSync(file).isFile()) continue;
    assert.ok(!/(^|\/)(?:\.env|\.git(?:\/|$)|node_modules|output|tests\/fixtures|[^/]+\.neuroatlas$)/.test(name), name);
    files[name] = digest(read(name));
  }
  return files;
};
function notices() {
  const deps = new Set(Object.keys(app.dependencies));
  const texts = [readFileSync('LICENSE', 'utf8'), readFileSync('LICENSE-MIT', 'utf8')];
  for (const name of deps) {
    const dir = join('node_modules', name);
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json')));
    texts.push(name + ' ' + pkg.version + '\n' + readFileSync(join(dir, 'LICENSE'), 'utf8'));
    for (const dependency of Object.keys(pkg.dependencies || {})) deps.add(dependency);
  }
  save('THIRD-PARTY-NOTICES.txt', texts.join('\n\n---\n\n'));
  for (const name of [
    'GNU-GPL-3.0.txt',
    'AAL-NOTICE.md',
    'AAL3-GPL-EVIDENCE.json',
    'SPM12-LICENCE.txt',
    'Colin27-LICENSE.txt',
  ]) {
    save('data/licenses/' + name, readFileSync('data-sources/legacy-v4/public-data/aal-v3/licenses/' + name));
  }
  for (const name of ['downloads.json', 'literature-downloads.json'])
    save('data/licenses/' + name, readFileSync('data-sources/v5/' + name));
}
function packSources(commit) {
  mkdirSync(join(out, 'sources'), {recursive: true});
  // No local notes, fixtures, unreviewed caches or research project files.
  const permitted = [
    'src',
    'scripts/v5',
    'data-sources/v5',
    'data-sources/curated-v4',
    'vite.config.js',
    'package.json',
    'package-lock.json',
    'LICENSE',
    'LICENSE-MIT',
    'README.md',
    'README.en.md',
  ];
  execFileSync('git', [
    'archive',
    '--format=zip',
    '--prefix=neuroatlas/',
    '--output=' + join(out, 'sources/neuroatlas.zip'),
    commit,
    '--',
    ...permitted,
  ]);
  save(
    'sources/index.txt',
    [
      'NeuroAtlas ' + app.version + ' · application and conversion sources',
      'https://github.com/PKU-ZhanLab/Brian-Learning/tree/' + commit,
      'Local source archive: neuroatlas.zip',
      'Atlas downloads and digests: ../data/licenses/downloads.json',
      'Literature inputs: ../data/licenses/literature-downloads.json',
      'Derived ODbL database manifest: ../data/v5/lit/index.json',
      'Classic workspace source: https://github.com/PKU-ZhanLab/Brian-Learning/tree/f1ce6b4c9f9fac583c8972b1232175177cac240e',
      'Original licences: ../data/licenses/NOTICE-V5.md and ../THIRD-PARTY-NOTICES.txt',
    ].join('\n') + '\n',
  );
}

if (!process.argv.includes('--verify')) {
  const before = source();
  assert.ok(before.clean, 'Build from a clean commit. For development use npm run build.');
  await build({base, build: {outDir: out, emptyOutDir: true}});
  assert.deepEqual(source(), before);
  notices();
  packSources(before.originCommit);
  if (domain) save('CNAME', domain + '\n');
  save('.nojekyll', '');
  save('.gitattributes', '* -text\n');
  save('build-source.json', before);
  save('build-files.json', {
    schema: 'neuroatlas-build-output-v1',
    version: app.version,
    originCommit: before.originCommit,
    files: manifest(),
  });
}
const receipt = JSON.parse(read('build-files.json'));
const provenance = JSON.parse(read('build-source.json'));
assert.ok(provenance.clean);
assert.equal(provenance.base, base);
if (domain) assert.equal(read('CNAME').toString().trim(), domain);
else assert.ok(!receipt.files.CNAME);
assert.equal(receipt.version, app.version);
assert.equal(receipt.originCommit, provenance.originCommit);
assert.equal(provenance.originCommit, git('rev-parse', 'HEAD'));
assert.deepEqual(receipt.files, manifest());
const results = JSON.parse(read('results/manifest.json'));
assert.equal(results.base, base);
assert.equal(results.records.length, 16);
for (const row of results.records) assert.equal(receipt.files[row.file], row.sha256, row.file);
for (const name of [
  'index.html',
  'classic/index.html',
  'results/index.html',
  'results/index.en.html',
  'sources/neuroatlas.zip',
  'THIRD-PARTY-NOTICES.txt',
]) {
  assert.ok(read(name).length > 0, name);
}
for (const page of ['index.html', 'classic/index.html']) {
  for (const m of read(page)
    .toString()
    .matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
    assert.ok(m[1].startsWith(base), m[1]);
    assert.ok(receipt.files[m[1].slice(base.length)] || m[1].endsWith('/'), m[1]);
  }
}
execFileSync(process.execPath, ['scripts/v5/validate.mjs', relative(process.cwd(), out)], {stdio: 'inherit'});
execFileSync(process.execPath, ['scripts/v5/build_first_view.mjs', '--check', relative(process.cwd(), out)], {
  stdio: 'inherit',
});
console.log(
  'Verified ' + Object.keys(receipt.files).length + ' files for ' + app.version + ' (' + receipt.originCommit + ').',
);
