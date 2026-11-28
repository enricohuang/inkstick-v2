import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compileDocumentSetAsync, compileTextAsync, createWebIncludeResolver, preprocessText, preprocessTextAsync, preprocessingCapabilities,
} from '@inkstick/core';

const web = 'https://modules.example.test';
const rootLocation = { file: 'dispatch.ink', line: 1, column: 1 };
const request = (target, from) => ({ target, from, location: rootLocation });
const prepare = (source, include) => preprocessTextAsync(source, { sourceName: rootLocation.file, include });

async function server(t, handle) {
  const instance = createServer(handle);
  instance.listen(0, '127.0.0.1');
  await once(instance, 'listening');
  t.after(() => {
    const closed = once(instance, 'close');
    instance.close();
    instance.closeAllConnections();
    return closed;
  });
  return `http://127.0.0.1:${instance.address().port}`;
}

test('a loopback redirect determines the base for relative includes and physical source origins', async t => {
  const requests = [];
  const origin = await server(t, (incoming, outgoing) => {
    requests.push(incoming.url);
    if (incoming.url === '/entry.ink') outgoing.writeHead(302, { Location: '/version/modules/release.ink' }).end();
    else if (incoming.url === '/version/modules/release.ink') outgoing.end('!include labels.ink\nclass Desk');
    else if (incoming.url === '/version/modules/labels.ink') outgoing.end('  class "Locker bay" as Locker');
    else outgoing.writeHead(404).end();
  });
  const result = await compileTextAsync(`!include ${origin}/entry.ink`, {
    sourceName: 'dispatch.ink', include: createWebIncludeResolver(),
  });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes.map(node => node.id), ['Locker', 'Desk']);
  assert.deepEqual(requests, ['/entry.ink', '/version/modules/release.ink', '/version/modules/labels.ink']);
  assert.deepEqual(result.sourceMap['nodes.0'], {
    file: origin + '/version/modules/labels.ink', line: 1, column: 3,
    expansionTrace: [rootLocation, { file: origin + '/version/modules/release.ink', line: 1, column: 1 }],
  });
});

test('HTTP wrapper and subpart selection remain available in both include policies', async () => {
  const include = createWebIncludeResolver({ fetch: async () => new Response(
    '@startuml(id=source)\nclass Before\n@enduml\n@startuml(id=selected)\nclass Selected\n@enduml\n' +
    '!startsub named\nclass Subset\n!endsub',
  ) });
  for (const includeBehavior of ['documented', 'plantuml-1.2026.8']) {
    const compiled = await compileDocumentSetAsync(`@startuml\n!include ${web}/all.ink!selected\n@enduml\n` +
      `@startuml\n!includesub ${web}/all.ink!named\n@enduml`, { include, includeBehavior });
    assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
    assert.deepEqual(compiled.input.documents.map(entry => entry.diagram.nodes[0].id), ['Selected', 'Subset']);
  }
});

test('the loopback chain snapshots headers and clears them after a cross-origin redirect', async t => {
  const witnessed = [];
  const destination = await server(t, (incoming, outgoing) => {
    witnessed.push([incoming.url, incoming.headers.authorization, incoming.headers['x-workflow']]);
    outgoing.end('class Final');
  });
  const origin = await server(t, (incoming, outgoing) => {
    witnessed.push([incoming.url, incoming.headers.authorization, incoming.headers['x-workflow']]);
    outgoing.writeHead(307, { Location: incoming.url === '/entry' ? '/continue' : destination + '/body' }).end();
  });
  const headers = new Headers({ Authorization: 'Delivery demo', 'x-workflow': 'Inventory' });
  const include = createWebIncludeResolver({ headers });
  headers.set('Authorization', 'Changed');
  assert.deepEqual(await include(request(origin + '/entry')), { id: destination + '/body', source: 'class Final' });
  assert.deepEqual(witnessed, [
    ['/entry', 'Delivery demo', 'Inventory'], ['/continue', 'Delivery demo', 'Inventory'], ['/body', undefined, undefined],
  ]);
});

test('only executed HTTP and relative URL module requests use the supplied fetch capability', async () => {
  const requested = [];
  const include = createWebIncludeResolver({ fetch: async target => {
    requested.push(String(target));
    return new Response('class Released');
  } });
  assert.equal(await include(request('local.ink', 'local/root.ink')), undefined);
  assert.equal(await include(request('<theme/route>', web + '/root')), undefined);
  const result = await prepare(`!if 0\n!include ${web}/skipped.ink\n!endif\n!include ${web}/opened.ink`, include);
  assert.equal(result.ok, true);
  assert.deepEqual(requested, [web + '/opened.ink']);
  assert.equal(result.value.source, 'class Released');
  assert.equal(preprocessingCapabilities.async.scope, 'SDK');
});

test('missing modules and temporary HTTP failures retain located diagnostics and retry semantics', async () => {
  let failures = 0, missed = 0;
  const include = createWebIncludeResolver({ fetch: async target => {
    const path = new URL(target).pathname;
    if (path === '/missing') { missed++; return new Response(null, { status: 404 }); }
    if (path === '/gone') return new Response(null, { status: 410 });
    return ++failures === 1 ? new Response(null, { status: 503 }) : new Response('class Retried');
  } });
  for (const path of ['/missing', '/gone', '/missing']) {
    const result = await prepare(`!include ${web}${path}`, include);
    assert.equal(result.ok, false);
    assert.match(result.diagnostics[0].message, /was not found/);
    assert.deepEqual(result.diagnostics[0].location, rootLocation);
  }
  assert.equal(missed, 1);
  const failed = await prepare(`!include ${web}/temporary`, include);
  assert.equal(failed.ok, false);
  assert.match(failed.diagnostics[0].message, /HTTP 503/);
  assert.equal((await prepare(`!include ${web}/temporary`, include)).value.source, 'class Retried');
  assert.equal(failures, 2);
});

test('advertised and streamed bytes use the same located work limit', async () => {
  let cancelled = false;
  const include = createWebIncludeResolver({ fetch: async target => {
    if (new URL(target).pathname === '/header') return new Response('class Hidden', { headers: { 'Content-Length': '4000001' } });
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(4_000_001)); }, cancel() { cancelled = true; },
    }));
  } });
  for (const path of ['/header', '/stream']) {
    const result = await prepare(`!includeurl ${web}${path}`, include);
    assert.equal(result.ok, false);
    assert.deepEqual([result.diagnostics[0].code, result.diagnostics[0].message, result.diagnostics[0].location],
      ['text-unsupported', 'Remote include exceeds 4000000 bytes.', rootLocation]);
  }
  assert.equal(cancelled, true);
});

test('malformed UTF-8 is a located loading error and a later explicit request can recover', async () => {
  let calls = 0;
  const include = createWebIncludeResolver({ fetch: async () => ++calls === 1
    ? new Response(Uint8Array.from([0xc3, 0x28])) : new Response('class Recovered') });
  const result = await prepare(`!include ${web}/bad.ink`, include);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, rootLocation);
  assert.match(result.diagnostics[0].message, /not valid UTF-8/);
  assert.equal((await prepare(`!include ${web}/bad.ink`, include)).value.source, 'class Recovered');
});

test('the request timeout applies to a silent server and option errors are immediate', async t => {
  const origin = await server(t, () => {});
  const include = createWebIncludeResolver({ timeoutMs: 30 });
  const result = await prepare(`!include ${origin}/wait`, include);
  assert.equal(result.ok, false);
  assert.match(result.diagnostics[0].message, /timeout/i);
  assert.deepEqual(result.diagnostics[0].location, rootLocation);
  for (const timeoutMs of [0, 1.5, 300_001]) assert.throws(() => createWebIncludeResolver({ timeoutMs }), RangeError);
});

test('explicit URL credentials and non-HTTP redirect targets fail before a subsequent request', async () => {
  const requested = [];
  const include = createWebIncludeResolver({ fetch: async target => {
    requested.push(String(target));
    return new Response(null, { status: 302, headers: { Location: 'file:///tmp/example.ink' } });
  } });
  await assert.rejects(include(request('https://demo:secret@modules.example.test/root')), /Use resolver headers/);
  await assert.rejects(include(request(web + '/redirect')), /require HTTP or HTTPS/);
  assert.deepEqual(requested, [web + '/redirect']);
});

test('concurrent normalized names share a snapshot and oldest URLs are evicted', async () => {
  const seen = [];
  const include = createWebIncludeResolver({ fetch: async target => {
    seen.push(String(target));
    return new Response('class Cached');
  } });
  const [first, second] = await Promise.all([
    include(request('HTTPS://MODULES.EXAMPLE.TEST:443/release/../shared.ink#page')),
    include(request('../shared.ink', web + '/release/root.ink')),
  ]);
  assert.deepEqual(first, second);
  first.source = 'caller change';
  assert.equal(second.source, 'class Cached');
  for (let index = 0; index < 255; index++) await include(request(`${web}/module/${index}`));
  await include(request(web + '/shared.ink'));
  assert.equal(seen.length, 256);
  await include(request(web + '/new.ink'));
  await include(request(web + '/module/0'));
  assert.equal(seen.length, 258);
});

test('redirect counts, missing Location and sync misuse stay distinguishable', async () => {
  let requests = 0;
  const include = createWebIncludeResolver({ fetch: async target => {
    requests++;
    return new Response(null, { status: 308, headers: new URL(target).pathname === '/without' ? {} : { Location: '/again' } });
  } });
  const repeated = await prepare(`!include ${web}/again`, include);
  assert.equal(repeated.diagnostics[0].code, 'text-unsupported');
  assert.equal(repeated.diagnostics[0].message, 'Remote include exceeds five redirects.');
  assert.equal(requests, 6);
  const malformed = await prepare(`!include ${web}/without`, include);
  assert.equal(malformed.diagnostics[0].code, 'text-syntax');
  assert.match(malformed.diagnostics[0].message, /no Location header/);
  const sync = preprocessText(`!include ${web}/without`, { include });
  assert.equal(sync.diagnostics[0].code, 'text-unsupported');
  assert.match(sync.diagnostics[0].hint, /compileTextAsync/);
});

test('the runnable SDK example fetches only its own loopback modules and writes measured SVG', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'inkstick-web-example-'));
  try {
    const path = join(dir, 'output.svg');
    const demo = fileURLToPath(new URL('../examples/preprocess-web-include.mjs', import.meta.url));
    execFileSync(process.execPath, [demo, path], { timeout: 12_000 });
    const svg = await readFile(path, 'utf8');
    assert.match(svg, /Pickup locker/);
    assert.match(svg, /sends parcel/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
