import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createFileImageResolver, createWebImageResolver, InlineImageError, maxInlineImageBytes } from '@inkstick/core';

test('the local image loader resolves physical neighbours before configured paths', async t => {
  const base = await mkdtemp(join(tmpdir(), 'inkstick-image-loader-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  await Promise.all(['authored', 'assets'].map(path => mkdir(join(base, path))));
  await Promise.all([
    writeFile(join(base, 'authored', 'both.svg'), 'authored'),
    writeFile(join(base, 'assets', 'both.svg'), 'search'),
    writeFile(join(base, 'assets', 'fallback.svg'), 'fallback'),
    writeFile(join(base, 'assets', 'too-large.svg'), ''),
    mkdir(join(base, 'authored', 'fallback.svg')),
  ]);
  await truncate(join(base, 'assets', 'too-large.svg'), maxInlineImageBytes + 1);
  const load = createFileImageResolver({ baseDirectory: base, paths: ['assets'] });
  const from = join(base, 'authored', 'dock.ink');
  assert.equal(Buffer.from(load({ source: 'both.svg', from })).toString(), 'authored');
  assert.equal(Buffer.from(load({ source: 'fallback.svg', from })).toString(), 'fallback');
  assert.equal(load({ source: 'both.svg', from: 'https://example.org/dock.ink' }), undefined);
  assert.equal(load({ source: 'https://example.org/both.svg', from }), undefined);
  assert.throws(() => load({ source: 'too-large.svg', from }), error => error instanceof InlineImageError && error.unsupported);
});

test('the web image loader shares normalized requests and clears credentials on a cross-origin redirect', async () => {
  const calls = [];
  const load = createWebImageResolver({
    headers: { Authorization: 'Bearer test-token' },
    fetch: async (url, options) => {
      calls.push([url, new Headers(options.headers).get('authorization')]);
      if (url === 'http://127.0.0.1:8100/docs/mark.svg') {
        return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1:8200/mark.svg' } });
      }
      return new Response('<svg viewBox="0 0 4 6"/>');
    },
  });
  const a = { source: 'mark.svg#one', from: 'http://127.0.0.1:8100/docs/index.ink' };
  const b = { ...a, source: 'mark.svg#two' };
  const snapshots = await Promise.all([load(a), load(b)]);
  assert.deepEqual(snapshots.map(bytes => Buffer.from(bytes).toString()), Array(2).fill('<svg viewBox="0 0 4 6"/>'));
  assert.deepEqual(calls, [
    ['http://127.0.0.1:8100/docs/mark.svg', 'Bearer test-token'],
    ['http://127.0.0.1:8200/mark.svg', null],
  ]);
});

test('web byte limits are located image-budget errors and a failed URL can retry', async () => {
  let calls = 0;
  const load = createWebImageResolver({
    fetch: async () => ++calls === 1
      ? new Response('content', { headers: { 'content-length': String(maxInlineImageBytes + 1) } })
      : new Response('retry'),
  });
  const request = { source: 'http://127.0.0.1:8100/mark.svg' };
  await assert.rejects(load(request), error => error instanceof InlineImageError && error.unsupported);
  assert.equal(Buffer.from(await load(request)).toString(), 'retry');
});
