import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata, parseText } from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const sourceZip = source => zipRecords([{ name: 'kit/entry.ink', source }]).bytes;
const importPage = '!import kit.zip\n!include kit/entry.ink';

async function run(args, cwd, source = '') {
  const child = spawn(process.execPath, [cli, ...args], { cwd });
  const stdout = [];
  const stderr = [];
  child.stdout.on('data', chunk => stdout.push(chunk));
  child.stderr.on('data', chunk => stderr.push(chunk));
  const done = once(child, 'close');
  child.stdin.end(source);
  const [status] = await done;
  return { status, text: Buffer.concat(stdout).toString(), error: Buffer.concat(stderr).toString() };
}

async function scratch(t) {
  const root = await mkdtemp(join(tmpdir(), 'inkstick-cli-archive-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function serve(t, handle) {
  const server = createServer(handle);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test('preprocesses, compiles and validates a JAR found on the ordered CLI include path', async t => {
  const dir = await scratch(t);
  for (const child of ['drawings', 'first', 'second']) await mkdir(join(dir, child));
  await writeFile(join(dir, 'drawings/root.ink'), importPage.replace('kit.zip', 'workflow.jar'));
  await writeFile(join(dir, 'first/workflow.jar'), sourceZip('class First'));
  await writeFile(join(dir, 'second/workflow.jar'), sourceZip('class Second'));
  const flags = ['drawings/root.ink', '--include-path', 'first', '--include-path', 'second'];
  const expanded = await run(['preprocess', ...flags, '--json'], dir);
  assert.equal(expanded.status, 0, expanded.error);
  assert.equal(JSON.parse(expanded.text).source, 'class First');
  const compiled = await run(['compile', ...flags], dir);
  assert.equal(compiled.status, 0, compiled.error);
  assert.deepEqual(JSON.parse(compiled.text), parseText('class First'));
  const validated = await run(['validate', ...flags, '--json'], dir);
  assert.equal(validated.status, 0, validated.error);
  assert.equal(JSON.parse(validated.text).ok, true);
});

test('uses the physical local module directory when it imports an archive', async t => {
  const dir = await scratch(t);
  await mkdir(join(dir, 'relative'));
  await writeFile(join(dir, 'kit.zip'), sourceZip('class Wrong'));
  await writeFile(join(dir, 'relative/kit.zip'), sourceZip('class Right'));
  await writeFile(join(dir, 'relative/dispatch.ink'), importPage);
  const result = await run(['compile', '-'], dir, '!include relative/dispatch.ink');
  assert.equal(result.status, 0, result.error);
  assert.deepEqual(JSON.parse(result.text), parseText('class Right'));
});

test('follows redirected HTTP modules to relative archive imports and renders without replay', async t => {
  const bytes = sourceZip('class Web');
  const seen = [];
  const root = await serve(t, (request, response) => {
    seen.push(request.url);
    if (request.url === '/current') response.writeHead(302, { Location: '/live/dispatch.ink' }).end();
    else if (request.url === '/live/dispatch.ink') response.end(importPage);
    else if (request.url === '/live/kit.zip') response.writeHead(302, { Location: '/bundles/edition.jar' }).end();
    else if (request.url === '/bundles/edition.jar') response.end(bytes);
    else response.writeHead(404).end();
  });
  const original = `!include ${root}/current`;
  const rendered = await run(['render', '-', '--metadata'], undefined, original);
  assert.equal(rendered.status, 0, rendered.error);
  // The explicit HTTP include can override an imported archive member.
  assert.deepEqual(seen, ['/current', '/live/dispatch.ink', '/live/kit.zip', '/bundles/edition.jar', '/live/kit/entry.ink']);
  const metadata = extractDiagramMetadata(rendered.text);
  assert.equal(metadata.source, original);
  assert.deepEqual(metadata.model, parseText('class Web'));
});

test('preserves archive use through selection of a later named document', async t => {
  const dir = await scratch(t);
  await writeFile(join(dir, 'kit.zip'), sourceZip('class Anchor'));
  const source = `@startuml(id=intake) intake
!import kit.zip
!include kit/entry.ink
@enduml
@startuml(id=review) review
!include kit/entry.ink
class Review
Review -- Anchor
@enduml`;
  const result = await run(['render', '-', '--document', 'review', '--metadata'], dir, source);
  assert.equal(result.status, 0, result.error);
  const metadata = extractDiagramMetadata(result.text);
  assert.equal(metadata.source, source);
  assert.equal(metadata.document.sourceId, 'review');
  assert.deepEqual(metadata.model.nodes.map(node => node.id), ['Anchor', 'Review']);
});

test('returns located CLI validation diagnostics for unavailable and unsupported archives', async t => {
  const dir = await scratch(t);
  await writeFile(join(dir, 'kit.zip'), zipRecords([{ name: 'kit/entry.ink', method: 12 }]).bytes);
  const missing = await run(['validate', '-', '--json'], dir, '!import unavailable.jar\nclass Desk');
  assert.equal(missing.status, 1);
  const absent = JSON.parse(missing.text).diagnostics[0];
  assert.equal(absent.code, 'text-syntax');
  assert.equal(absent.location.line, 1);
  assert.match(absent.message, /not found/);
  const unsupported = await run(['validate', '-', '--json'], dir, importPage);
  assert.equal(unsupported.status, 1);
  const diagnostic = JSON.parse(unsupported.text).diagnostics[0];
  assert.equal(diagnostic.code, 'text-unsupported');
  assert.equal(diagnostic.location.line, 2);
  assert.match(diagnostic.message, /compression method 12/);
});

test('keeps local include paths separate from missing archive imports by an HTTP module', async t => {
  const dir = await scratch(t);
  await writeFile(join(dir, 'kit.zip'), sourceZip('class Local'));
  const seen = [];
  const root = await serve(t, (request, response) => {
    seen.push(request.url);
    if (request.url === '/external/source.ink') response.end(importPage);
    else response.writeHead(404).end();
  });
  const outcome = await run(['validate', '-', '--json', '--include-path', dir], dir, `!include ${root}/external/source.ink`);
  assert.equal(outcome.status, 1);
  assert.deepEqual(seen, ['/external/source.ink', '/external/kit.zip']);
  const diagnostic = JSON.parse(outcome.text).diagnostics[0];
  assert.equal(diagnostic.location.file, `${root}/external/source.ink`);
  assert.match(diagnostic.message, /Imported archive kit.zip was not found/);
});

test('preprocesses an archive-backed JSON resource and renders the canonical result without the archive', async t => {
  const dir = await scratch(t);
  const bytes = zipRecords([{
    name: 'records.json', source: '{"stage":"draft","stage":"ready","id":90071992547409937}',
  }]).bytes;
  await writeFile(join(dir, 'kit.zip'), bytes);
  const input = '!import kit.zip\n!$state=%load_json("records.json")\nclass Desk\njson Routes $state\nDesk -- Routes';
  const compiled = await run(['compile', '-'], dir, input);
  assert.equal(compiled.status, 0, compiled.error);
  await rm(join(dir, 'kit.zip'));
  const rendered = await run(['render', '-'], dir, compiled.text);
  assert.equal(rendered.status, 0, rendered.error);
  assert.match(rendered.text, /90071992547409937/);
});
