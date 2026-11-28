import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  compileDocumentSetAsync, compileTextAsync, createWebIncludeResolver, extractDiagramMetadata, preprocessText, preprocessTextAsync,
  preprocessingCapabilities, renderSvg, renderText,
} from '@inkstick/core';

const web = 'https://modules.example.test';
const rootLocation = { file: 'dispatch.ink', line: 1, column: 1 };
const request = (target, from) => ({ target, from, location: rootLocation });
const prepare = (source, include) => preprocessTextAsync(source, { sourceName: rootLocation.file, include });
const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

async function invoke(args, source, cwd) {
  const child = spawn(process.execPath, [cliPath, ...args], { cwd });
  const output = [], errors = [];
  child.stdout.on('data', chunk => output.push(chunk));
  child.stderr.on('data', chunk => errors.push(chunk));
  const finished = once(child, 'close');
  child.stdin.end(source);
  const [status] = await finished;
  return { status, bytes: Buffer.concat(output), stderr: Buffer.concat(errors).toString('utf8') };
}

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

test('CLI compile resolves the local search path and relative HTTP imports together', async t => {
  const taps = [];
  const origin = await server(t, (incoming, outgoing) => {
    taps.push(incoming.url);
    if (incoming.url === '/active') outgoing.writeHead(302, { Location: '/rev/main.ink' }).end();
    else if (incoming.url === '/rev/main.ink') outgoing.end('!include shared.ink\nRemote --> Local');
    else if (incoming.url === '/rev/shared.ink') outgoing.end('class Remote');
    else outgoing.writeHead(404).end();
  });
  const folder = await mkdtemp(join(tmpdir(), 'inkstick-web-cli-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const modules = join(folder, 'modules');
  await mkdir(modules);
  await writeFile(join(modules, 'shared.ink'), 'class Local');
  const root = join(folder, 'root.ink');
  await writeFile(root, `!include shared.ink\n!include ${origin}/active`);
  const result = await invoke(['compile', root, '--include-path', modules], undefined, folder);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.bytes).nodes.map(node => node.id), ['Local', 'Remote']);
  assert.deepEqual(taps, ['/active', '/rev/main.ink', '/rev/shared.ink']);
});

test('CLI preprocessing preserves source logs and one shared response across repeated imports', async t => {
  const taps = [];
  const origin = await server(t, (incoming, outgoing) => {
    taps.push(incoming.url);
    outgoing.end('!log Revision %now()\nA -> B: Slot %random(1,9)');
  });
  const source = `!include_many ${origin}/revision\n!include_many ${origin}/revision`;
  const cli = await invoke(['preprocess', '-', '--json', '--now', '1000', '--random-seed', '9'], source);
  assert.equal(cli.status, 0, cli.stderr);
  assert.deepEqual(taps, ['/revision']);
  const sdk = await preprocessTextAsync(source, { include: createWebIncludeResolver(), runtime: { now: 1000, seed: 9 } });
  const output = JSON.parse(cli.bytes);
  assert.equal(output.source, sdk.value.source);
  assert.deepEqual(output.logs, sdk.value.logs);
  assert.deepEqual(output.logs.map(entry => entry.text), ['Revision 1', 'Revision 1']);
});

test('CLI validate reports malformed remote input at its final physical URL', async t => {
  const origin = await server(t, (incoming, outgoing) => {
    if (incoming.url === '/active') outgoing.writeHead(302, { Location: '/rev/invalid.ink' }).end();
    else outgoing.end('class A\njson Payload {"state": [1,]}');
  });
  const source = `!include ${origin}/active`;
  const result = await invoke(['validate', '-', '--json'], source);
  assert.equal(result.status, 1, result.stderr);
  const outcome = JSON.parse(result.bytes);
  const diagnostic = outcome.diagnostics[0];
  assert.equal(outcome.ok, false);
  assert.match(diagnostic.message, /trailing commas/);
  assert.equal(diagnostic.location.file, origin + '/rev/invalid.ink');
  assert.equal(diagnostic.location.line, 2);
  assert.deepEqual(diagnostic.expansionTrace.map(frame => frame.line), [1]);
});

test('CLI visual exports reuse the async canonical model and preserve remote source snapshots', async t => {
  const taps = [];
  const origin = await server(t, (incoming, outgoing) => {
    taps.push(incoming.url);
    outgoing.end('class Rack\njson Status #aliceblue {"count":123}\nRack --> Status');
  });
  const source = `!include ${origin}/paint.ink`;
  const prepared = await compileTextAsync(source, { include: createWebIncludeResolver() });
  const expected = prepared.input;
  for (const renderer of ['inkstick', 'excalidraw']) {
    const svg = await invoke(['render', '-', '--format', 'svg', '--renderer', renderer, '--metadata'], source);
    assert.equal(svg.status, 0, svg.stderr);
    assert.equal(svg.bytes.toString(), await renderSvg(expected, { renderer, metadata: true }));
    const png = await invoke(['render', '-', '--format', 'png', '--renderer', renderer, '--metadata'], source);
    assert.equal(png.status, 0, png.stderr);
    assert.equal(extractDiagramMetadata(png.bytes).model.nodes[1].jsonData.entries[0].value.value, '123');
  }
  assert.deepEqual(taps, Array(5).fill('/paint.ink'));
});

test('an imported newpage is detected once and selected after async compilation', async t => {
  const taps = [];
  const origin = await server(t, (incoming, outgoing) => {
    taps.push(incoming.url);
    outgoing.end('class Arrival\nnewpage\nclass Dispatch');
  });
  const source = `!include ${origin}/pages.ink`;
  const rendered = await invoke(['render', '-', '--format', 'svg', '--document', '2'], source);
  assert.equal(rendered.status, 0, rendered.stderr);
  const svg = rendered.bytes.toString();
  assert.match(svg, /Dispatch/);
  assert.doesNotMatch(svg, /Arrival/);
  assert.deepEqual(taps, ['/pages.ink']);
});

test('CLI terminal rendering handles a remote text module through the shared resolver', async t => {
  const body = 'class Dispatch\nclass Locker\nDispatch --> Locker : uses';
  const origin = await server(t, (_incoming, outgoing) => outgoing.end(body));
  const projected = await invoke(['render', '-', '--format', 'utxt'], `!include ${origin}/caption`);
  assert.equal(projected.status, 0, projected.stderr);
  assert.equal(projected.bytes.toString(), (await renderText(body, { format: 'utxt' })).text);
});

test('local HTTP module redirects preserve relative JSON data loads in SDK and CLI', async t => {
  const taps = [];
  const origin = await server(t, (incoming, outgoing) => {
    taps.push(incoming.url);
    if (incoming.url === '/current') outgoing.writeHead(302, { Location: '/release/model.ink' }).end();
    else if (incoming.url === '/release/model.ink') outgoing.end('!$row = %load_json("routes.json")\nA -> B: $row.lane %size($row)');
    else if (incoming.url === '/release/routes.json') outgoing.end('{"lane":"old","lane":"West"}');
    else outgoing.writeHead(404).end();
  });
  const source = `!include ${origin}/current`;
  const cli = await invoke(['compile', '-'], source);
  assert.equal(cli.status, 0, cli.stderr);
  const sdk = await compileTextAsync(source, { include: createWebIncludeResolver() });
  assert.equal(sdk.ok, true, JSON.stringify(sdk.diagnostics));
  assert.equal(JSON.parse(cli.bytes).events[0].label, sdk.input.events[0].label);
  assert.equal(sdk.input.events[0].label, 'West 2');
  assert.deepEqual(taps, Array.from({ length: 2 }, () => ['/current', '/release/model.ink', '/release/routes.json']).flat());
});

test('the runnable loopback example can select CLI rendering', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'inkstick-web-cli-example-'));
  try {
    const svgPath = join(folder, 'cli.svg');
    const demo = fileURLToPath(new URL('../examples/preprocess-web-include.mjs', import.meta.url));
    execFileSync(process.execPath, [demo, svgPath, '--cli'], { timeout: 12_000, stdio: 'pipe' });
    assert.match(await readFile(svgPath, 'utf8'), /sends parcel/);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('live MCP continues to use only supplied modules', async t => {
  const calls = [];
  const origin = await server(t, (incoming, outgoing) => {
    calls.push(incoming.url);
    outgoing.end('class Remote');
  });
  const client = new Client({ name: 'passive-modules-only', version: '1.0.0' });
  const path = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path], stderr: 'pipe' }));
  try {
    const target = origin + '/model';
    const first = await client.callTool({ name: 'inkstick_validate', arguments: { diagram: `!include ${target}` } });
    assert.equal(first.structuredContent.ok, false);
    const supplied = await client.callTool({ name: 'inkstick_validate', arguments: {
      diagram: `!include ${target}`, preprocess: { modules: { [target]: 'class Supplied' } },
    } });
    assert.equal(supplied.structuredContent.ok, true);
    assert.deepEqual(calls, []);
  } finally { await client.close(); }
});
