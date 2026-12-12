// Keep the published 4.3.1 application and versioned results reachable without
// importing its runtime or its data into a 5.x session. Pinned Git objects only.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';

export const classicRevision = '8e165baa9c8dca840efab22cf0c6cdb3d017f1a5';
const upstream = 'https://github.com/PKU-ZhanLab/Brian-Learning.git';
const originalBase = '/Brian-Learning/';
const git = (...args) => execFileSync('git', args, {stdio: ['ignore', 'pipe', 'pipe']});
const digest = data => createHash('sha256').update(data).digest('hex');

function archivedFiles(base) {
  try {
    git('cat-file', '-e', classicRevision + '^{commit}');
  } catch {
    // Shallow CI checkouts do not normally include the prior Pages branch.
    git('fetch', '--no-tags', '--depth=1', upstream, classicRevision);
  }
  const receipt = JSON.parse(git('show', classicRevision + ':build-files.json'));
  if (receipt.version !== '4.3.1' || Object.keys(receipt.files).length !== 225)
    throw Error('Unexpected classic release');
  const names = Object.keys(receipt.files);
  const input = names.map(name => classicRevision + ':' + name + '\n').join('');
  const raw = execFileSync('git', ['cat-file', '--batch'], {input, maxBuffer: 200 * 1024 * 1024});
  const files = new Map();
  let pos = 0;
  for (const name of names) {
    const end = raw.indexOf(10, pos);
    const [oid, type, size] = raw.toString('ascii', pos, end).split(' ');
    if (type !== 'blob' || !oid || !Number.isSafeInteger(+size) || name.includes('..') || name.startsWith('/'))
      throw Error('Bad classic asset ' + name);
    let bytes = raw.subarray(end + 1, end + 1 + Number(size));
    pos = end + 2 + Number(size);
    if (digest(bytes) !== receipt.files[name]) throw Error('Classic integrity failure: ' + name);
    if (name.startsWith('.') || name === 'build-source.json') continue;
    const result = name.startsWith('results/');
    if (/\.(js|css|html)$/.test(name)) {
      const prefix = result ? base : base + 'classic/';
      if (prefix !== originalBase) bytes = Buffer.from(bytes.toString('utf8').replaceAll(originalBase, prefix));
    }
    if (result && base !== originalBase && name === 'results/manifest.json') continue;
    files.set(result ? name : 'classic/' + name, bytes);
  }
  if (base !== originalBase) {
    const manifest = JSON.parse(git('show', classicRevision + ':results/manifest.json'));
    manifest.base = base;
    for (const row of manifest.records) row.sha256 = digest(files.get(row.file));
    files.set('results/manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));
  }
  // The 4.x application also links to the result index below its own base.
  for (const [name, bytes] of [...files]) if (name.startsWith('results/')) files.set('classic/' + name, bytes);
  files.set(
    'classic/release.json',
    Buffer.from(JSON.stringify({version: receipt.version, source: receipt.originCommit, pages: classicRevision})),
  );
  return files;
}

const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
};
export function classicPlugin() {
  let config;
  return {
    name: 'neuroatlas-published-results',
    configResolved(value) {
      config = value;
    },
    configureServer(server) {
      let archive;
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url, 'http://localhost');
        if (!url.pathname.startsWith(config.base)) return next();
        let path = url.pathname.slice(config.base.length);
        if (!/^(classic|results)(\/|$)/.test(path)) return next();
        if (path.endsWith('/')) path += 'index.html';
        archive ||= archivedFiles(config.base);
        const bytes = archive.get(path);
        if (!bytes) {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.setHeader('Content-Type', types[path.split('.').pop()] || 'application/octet-stream');
        res.end(bytes);
      });
    },
    writeBundle(options) {
      const output = resolve(options.dir);
      const files = archivedFiles(config.base);
      for (const [name, bytes] of files) {
        const absolute = join(output, name);
        mkdirSync(dirname(absolute), {recursive: true});
        writeFileSync(absolute, bytes);
      }
      console.log('Verified 4.3.1 archive and restored fixed result URLs.');
    },
  };
}
