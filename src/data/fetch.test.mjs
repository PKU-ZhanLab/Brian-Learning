import assert from 'node:assert/strict';
import test from 'node:test';
import {gzipSync} from 'node:zlib';
import {fetchBytes} from './fetch.js';
import {digest} from './integrity.js';

test('verify the uncompressed content, not just its size', async t => {
  const expected = Uint8Array.of(0, 4, 3, 1);
  const sha256 = await digest(expected);
  t.mock.method(globalThis, 'fetch', async () => new Response(gzipSync(expected)));
  assert.deepEqual(await fetchBytes('example.bin.gz', {sha256}), expected);
  globalThis.fetch.mock.mockImplementation(async () => new Response(Uint8Array.of(0, 4, 3, 2)));
  await assert.rejects(fetchBytes('example.bin.gz', {sha256, attempts: 1}), /checksum/);
});
