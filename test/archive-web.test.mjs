import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { ArchiveError, archiveLimits, createWebLibraryResolver } from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const request = (target, from) => ({ target, from, location: { line: 1, column: 1 } });
const data = zipRecords([{ name: 'dispatch/entry.ink', source: 'class Remote' }]).bytes;
const body = library => library?.include(request('dispatch/entry.ink'));
const archiveError = (unsupported, message) => error =>
  error instanceof ArchiveError && error.unsupported === unsupported && message.test(error.message);

test('resolves HTTP-relative archive names, shares concurrent fetches and keeps final URL identity', async () => {
  const calls = [];
  const server = createServer((incoming, response) => {
    calls.push(incoming.url);
    if (incoming.url === '/draft/current.jar') response.writeHead(302, { Location: '../releases/dispatch.jar?edition=2' }).end();
    else if (incoming.url === '/releases/dispatch.jar?edition=2') response.end(data);
    else response.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const resolve = createWebLibraryResolver();
    const [first, second] = await Promise.all([
      resolve(request('current.jar', `${origin}/draft/root.ink`)),
      resolve(request(`${origin}/draft/current.jar#component`)),
    ]);
    assert.equal(first, second);
    assert.equal(first.id, `${origin}/releases/dispatch.jar?edition=2`);
    assert.deepEqual(body(first), {
      id: `archive:///${encodeURIComponent(first.id)}/dispatch/entry.ink`,
      source: 'class Remote',
    });
    assert.deepEqual(calls, ['/draft/current.jar', '/releases/dispatch.jar?edition=2']);
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
  }
});

test('reuses an immutable parsed snapshot across distinct redirect aliases', async () => {
  let deliveries = 0;
  const resolve = createWebLibraryResolver({ fetch: async url => {
    if (url.endsWith('/release')) {
      deliveries++;
      return new Response(deliveries === 1 ? data : Buffer.from('later response'));
    }
    return new Response(null, { status: 301, headers: { location: '/release' } });
  } });
  const first = await resolve(request('https://docs.example.org/a'));
  const second = await resolve(request('https://docs.example.org/b'));
  assert.equal(second, first);
  assert.equal(deliveries, 2);
  assert.equal(body(second).source, 'class Remote');
});

test('passes supplied headers until a cross-origin redirect and snapshots their values', async () => {
  const trace = [];
  const headers = new Headers({ 'x-resource-token': 'carrier' });
  const resolve = createWebLibraryResolver({ headers, fetch: async (url, options) => {
    const requestHeaders = new Headers(options.headers);
    trace.push([url, requestHeaders.get('x-resource-token'), options.redirect]);
    if (url.endsWith('/root')) {
      options.headers.set('x-resource-token', 'mutated by client');
      return new Response(null, { status: 303, headers: { location: '/same' } });
    }
    if (url.endsWith('/same'))
      return new Response(null, { status: 307, headers: { location: 'https://cdn.example.org/final' } });
    return new Response(data);
  } });
  headers.set('x-resource-token', 'changed by caller');
  assert.equal(body(await resolve(request('https://docs.example.org/root'))).source, 'class Remote');
  assert.deepEqual(trace, [
    ['https://docs.example.org/root', 'carrier', 'manual'],
    ['https://docs.example.org/same', 'carrier', 'manual'],
    ['https://cdn.example.org/final', null, 'manual'],
  ]);
});

test('caches missing resources and leaves local and catalog names to other capabilities', async () => {
  const calls = [];
  const resolve = createWebLibraryResolver({ fetch: async url => {
    calls.push(url);
    return new Response(null, { status: url.endsWith('gone') ? 410 : 404 });
  } });
  assert.equal(await resolve(request('./drawing.zip')), undefined);
  assert.equal(await resolve(request('<catalog>', 'https://example.org/root')), undefined);
  assert.equal(await resolve(request('https://example.org/missing')), undefined);
  assert.equal(await resolve(request('https://example.org/missing#section')), undefined);
  assert.equal(await resolve(request('https://example.org/gone')), undefined);
  assert.deepEqual(calls, ['https://example.org/missing', 'https://example.org/gone']);
});

test('maps content-length and streamed size limits to unsupported archive errors', async () => {
  let cancellations = 0;
  const large = archiveLimits.bytes + 1;
  const resolve = createWebLibraryResolver({ fetch: async url => {
    const declared = url.endsWith('/declared');
    const stream = new ReadableStream({
      start(controller) {
        if (!declared) controller.enqueue(new Uint8Array(large));
      },
      cancel() { cancellations++; },
    });
    return new Response(stream, declared ? { headers: { 'content-length': String(large) } } : undefined);
  } });
  const sizeError = archiveError(true, /Remote archive exceeds 16000000 bytes/);
  await assert.rejects(resolve(request('https://example.org/declared')), sizeError);
  await assert.rejects(resolve(request('https://example.org/chunked')), sizeError);
  assert.equal(cancellations, 2);
});

test('bounds redirects and reports a missing Location header independently', async () => {
  let requests = 0;
  const resolve = createWebLibraryResolver({ fetch: async url => {
    requests++;
    return new Response(null, { status: 308, ...(!url.endsWith('/missing') && { headers: { location: '/repeat' } }) });
  } });
  await assert.rejects(resolve(request('https://example.org/start')), archiveError(true, /exceeds five redirects/));
  assert.equal(requests, 6);
  await assert.rejects(resolve(request('https://example.org/missing')), /Remote archive redirect has no Location header/);
});

test('shares and retries a failed fetch without storing an unusable snapshot', async () => {
  let attempts = 0;
  const resolve = createWebLibraryResolver({ fetch: async () => {
    attempts++;
    return attempts === 1 ? new Response(null, { status: 503 }) : new Response(data);
  } });
  const input = request('https://example.org/revision');
  const first = await Promise.allSettled([resolve(input), resolve(input)]);
  assert.ok(first.every(reply => reply.status === 'rejected' && /HTTP 503/.test(reply.reason.message)));
  assert.equal(attempts, 1);
  assert.equal(body(await resolve(input)).source, 'class Remote');
  assert.equal(attempts, 2);
});

test('validates HTTP URL credentials, protocols and timeout options', async () => {
  const resolve = createWebLibraryResolver({ fetch: async () => { throw new Error('Not a valid target'); } });
  await assert.rejects(resolve(request('https://user:token@example.org/kit')), /Use resolver headers for URL authentication/);
  await assert.rejects(resolve(request('file:///kit', 'https://example.org/root')), /Web resources require HTTP or HTTPS/);
  assert.throws(() => createWebLibraryResolver({ timeoutMs: 300_001 }), /timeoutMs must be an integer/);
});

test('returns invalid archives lazily and validates them on member access', async () => {
  const resolve = createWebLibraryResolver({ fetch: async () => new Response('invalid archive') });
  const library = await resolve(request('https://example.org/broken'));
  assert.equal(library.id, 'https://example.org/broken');
  assert.throws(() => body(library), archiveError(false, /no complete ZIP end record/));
});
