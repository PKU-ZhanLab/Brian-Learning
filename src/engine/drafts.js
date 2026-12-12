// IndexedDB only. Each short transaction changes the index, checked manifest
// and referenced bytes together. The same NIfTI is stored just once by hash.
import {projectParts, readProject} from './project.js';
let connection;
function database() {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open('neuroatlas-recovery-v1', 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const name of ['index', 'snapshots', 'files', 'chunks'])
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          connection = null;
        };
        db.onclose = () => {
          connection = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('blocked'));
    }).catch(e => {
      connection = null;
      throw e;
    });
  return connection;
}

async function transaction(mode, run) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      mode === 'list' ? ['index'] : ['index', 'snapshots', 'files', 'chunks'],
      mode === 'write' ? 'readwrite' : 'readonly',
    );
    let out, reason;
    tx.oncomplete = () => resolve(out);
    tx.onabort = () => reject(reason || tx.error || new Error('aborted'));
    const store = key => tx.objectStore(key);
    const req = store('index').getAll();
    req.onsuccess = () => {
      try {
        out = run(req.result, store);
      } catch (e) {
        reason = e;
        tx.abort();
      }
    };
  });
}
export const listDrafts = () => transaction('list', rows => rows.sort((a, b) => b.date.localeCompare(a.date)));

export function updateFiles(records, key, next = []) {
  const live = new Set(records.filter(r => r.id !== key).flatMap(r => r.hashes));
  const old = new Set(records.find(r => r.id === key)?.hashes || []);
  return {
    insert: next.filter(h => !live.has(h) && !old.has(h)),
    remove: [...old].filter(h => !live.has(h) && !next.includes(h)),
  };
}
export function checkRevision(records, {id, revision}) {
  if ((records.find(r => r.id === id)?.revision || 0) !== revision) throw Error('conflict');
}

// Some private WebKit stores reject even a one-byte Blob. Keep the fast
// native Blob path where available and fall back to bounded IDB records.
// Resolve byte reads before opening the atomic write transaction.
let buffersOnly = false;
const chunkRange = hash => IDBKeyRange.bound([hash, 0], [hash, Number.MAX_SAFE_INTEGER]);
const chunkSize = 4 * 1024 * 1024;
function purge(store, hash) {
  store('files').delete(hash);
  store('chunks').delete(chunkRange(hash));
}
export async function writeDraft(session, state) {
  const {prefix, files, meta} = await projectParts(state);
  const hashes = [...files.keys()];
  const snapshot = await prefix.arrayBuffer();
  const parts = new Map();
  const prepare = async () => {
    const rows = await listDrafts();
    for (const h of updateFiles(rows, session.id, hashes).insert) {
      const file = files.get(h),
        buffers = [];
      for (let i = 0; i < file.size; i += chunkSize) buffers.push(await file.slice(i, i + chunkSize).arrayBuffer());
      parts.set(h, buffers);
    }
  };
  const record = {
    id: session.id,
    revision: session.revision + 1,
    hashes,
    name: meta.name,
    date: meta.date,
    images: meta.assets.length,
  };
  const write = () =>
    transaction('write', (rows, store) => {
      checkRevision(rows, session);
      const {insert, remove} = updateFiles(rows, session.id, hashes);
      for (const h of insert) {
        if (buffersOnly) {
          const blocks = parts.get(h);
          if (!blocks) throw Error('conflict');
          blocks.forEach((block, i) => store('chunks').put(block, [h, i]));
          store('files').put({count: blocks.length}, h);
        } else store('files').put(files.get(h).slice(), h);
      }
      for (const h of remove) purge(store, h);
      store('snapshots').put(snapshot, session.id);
      store('index').put(record, session.id);
      return record;
    });
  if (buffersOnly) await prepare();
  try {
    return await write();
  } catch (e) {
    if (buffersOnly || !hashes.length || !['UnknownError', 'AbortError', 'DataCloneError'].includes(e.name)) throw e;
    buffersOnly = true;
    await prepare();
    return write();
  }
}
export async function loadDraft(record) {
  const pending = await transaction('read', (rows, store) => {
    checkRevision(rows, record);
    return {
      prefix: store('snapshots').get(record.id),
      assets: record.hashes.map(h => [store('files').get(h), store('chunks').getAll(chunkRange(h))]),
    };
  });
  const blobs = pending.assets.map(([meta, chunks]) => {
    if (meta.result instanceof Blob) return meta.result;
    if (!meta.result?.count || meta.result.count !== chunks.result.length) throw Error('checksum');
    return new Blob(chunks.result);
  });
  const project = await readProject(new Blob([pending.prefix.result, ...blobs]));
  return {...project, draft: record};
}
export async function deleteDraft(record) {
  await transaction('write', (rows, store) => {
    checkRevision(rows, record);
    const {remove} = updateFiles(rows, record.id);
    for (const h of remove) purge(store, h);
    store('snapshots').delete(record.id);
    store('index').delete(record.id);
  });
}
