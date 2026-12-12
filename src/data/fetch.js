// Asset loading. Binary assets are stored gzip-compressed and inflated in the
// browser, so the site stays small on hosts that do not compress octet streams.

import {digest} from './integrity.js';

const BASE = (import.meta.env?.BASE_URL || '/').replace(/\/?$/, '/');

export const dataUrl = file => `${BASE}data/${file}`;

export async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Bytes of a data file, inflated when the payload is gzip.
 * Dropped connections are retried, because one lost atlas should not need a page reload.
 */
export async function fetchBytes(file, {signal, attempts = 4, sha256, priority = 'auto'} = {}) {
  const url = dataUrl(file);
  const verify = async bytes => {
    const data = bytes[0] === 0x1f && bytes[1] === 0x8b ? await gunzip(bytes) : bytes;
    if (sha256 && globalThis.crypto?.subtle && (await digest(data)) !== sha256)
      throw new Error(file + ': checksum mismatch');
    return data;
  };
  // Only public, content-verified atlas assets. Cache errors (quota, private
  // browsing, eviction) must never prevent downloading a fresh copy.
  let cache;
  if (sha256 && globalThis.crypto?.subtle && !signal) {
    try {
      cache = await globalThis.caches?.open('neuroatlas-public-v5');
      const cached = await cache?.match(url);
      if (cached && cached.headers.get('x-neuroatlas-sha256') === sha256) {
        return await verify(new Uint8Array(await cached.arrayBuffer()));
      }
    } catch {
      /* fall through to network */
    }
  }
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt) await wait(500 * attempt * attempt);
    try {
      const response = await fetch(url, {signal, priority, cache: attempt ? 'reload' : 'default'});
      if (!response.ok) {
        lastError = new Error(`${file}: HTTP ${response.status}`);
        if (response.status >= 400 && response.status < 500) break;
        continue;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const data = await verify(bytes);
      if (cache) cache.put(url, new Response(bytes, {headers: {'x-neuroatlas-sha256': sha256}})).catch(() => {});
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

export async function fetchJson(file, options) {
  const bytes = await fetchBytes(file, options);
  return JSON.parse(new TextDecoder().decode(bytes));
}

const TYPES = {uint8: Uint8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array, float32: Float32Array};

export async function fetchTyped(file, dtype, options) {
  const bytes = await fetchBytes(file, options);
  const Type = TYPES[dtype];
  if (!Type) throw new Error(`Unsupported dtype ${dtype}`);
  if (bytes.byteLength % Type.BYTES_PER_ELEMENT) throw new Error(`${file}: length is not a multiple of ${dtype}`);
  return new Type(bytes.buffer, bytes.byteOffset, bytes.byteLength / Type.BYTES_PER_ELEMENT);
}
