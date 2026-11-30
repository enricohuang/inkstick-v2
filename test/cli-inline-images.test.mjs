import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { extractDiagramMetadata, inlineImage } from '@inkstick/core';

const run = promisify(execFile);
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const invoke = (args, cwd) => run(process.execPath, [cli, ...args], { cwd });
const artwork = '<svg viewBox="0 0 7 5"><path d="M1 1h5v3H1z"/></svg>';

test('CLI capture resolves a local caption via search paths and replays canonical JSON offline', async t => {
  const tmp = await mkdtemp(join(tmpdir(), 'inkstick-cli-images-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  await mkdir(join(tmp, 'media'));
  await writeFile(join(tmp, 'media', 'gate.svg'), artwork);
  const drawer = 'title Dock <img:gate.svg>\nclass Gate';
  await writeFile(join(tmp, 'dock.ink'), drawer);
  const compiled = JSON.parse((await invoke(['compile', 'dock.ink', '--include-path', 'media'], tmp)).stdout);
  assert.deepEqual(compiled.images, { 'gate.svg': inlineImage(artwork) });
  const options = ['--renderer', 'inkstick', '--no-metadata'];
  await invoke(['render', 'dock.ink', '--include-path', 'media', ...options, '-o', 'authored.svg'], tmp);
  await writeFile(join(tmp, 'captured.json'), JSON.stringify(compiled));
  await rm(join(tmp, 'media', 'gate.svg'));
  await invoke(['render', 'captured.json', ...options, '-o', 'offline.svg'], tmp);
  assert.equal(await readFile(join(tmp, 'authored.svg'), 'utf8'), await readFile(join(tmp, 'offline.svg'), 'utf8'));
});

test('CLI capture follows an HTTP include origin and stores editable source with the captured image', async t => {
  const tmp = await mkdtemp(join(tmpdir(), 'inkstick-cli-web-images-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const requests = [];
  const server = createServer((request, response) => {
    requests.push(request.url);
    if (request.url === '/module/source.ink') response.end('title Gate <img:mark.svg> <img:mark.svg>');
    else if (request.url === '/module/mark.svg') response.end(artwork);
    else { response.statusCode = 404; response.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const source = `!includeurl http://127.0.0.1:${server.address().port}/module/source.ink\nclass Dock`;
  await writeFile(join(tmp, 'dock.ink'), source);
  await invoke(['render', 'dock.ink', '--metadata', '-o', 'captured.svg'], tmp);
  assert.deepEqual(requests, ['/module/source.ink', '/module/mark.svg']);
  const drawing = await readFile(join(tmp, 'captured.svg'), 'utf8');
  const metadata = extractDiagramMetadata(drawing);
  assert.equal(metadata.source, source);
  assert.deepEqual(metadata.model.images, { 'mark.svg': inlineImage(artwork) });
  assert.equal((drawing.match(/data-image="mark\.svg"/g) ?? []).length, 2);
});

test('CLI validation points at an absent image in plain compact source', async t => {
  const tmp = await mkdtemp(join(tmpdir(), 'inkstick-cli-missing-images-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  await writeFile(join(tmp, 'dock.ink'), 'title Dock <img:missing.svg>\nclass Gate');
  const result = JSON.parse((await invoke(['validate', 'dock.ink', '--json'], tmp)).stdout);
  assert.equal(result.ok, true);
  assert.equal(result.diagnostics[0].code, 'rich-image-missing');
  assert.equal(result.diagnostics[0].location.line, 1);
  assert.equal(result.diagnostics[0].location.column, 12);
});
