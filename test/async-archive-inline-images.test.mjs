import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { compileDocumentSetAsync, compileText, compileTextAsync, createMemoryLibraryResolver, diagramImageUses, render } from '@inkstick/core';

const pack = await readFile(new URL('../examples/image-assets/dispatch-caption-pack.zip', import.meta.url));
const library = createMemoryLibraryResolver({ 'dispatch.zip': pack });
const member = '!import dispatch.zip\n!include dispatch/checkpoint.ink';
const run = promisify(execFile);
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

test('the async SDK uses an owning member and awaits explicit loaders for other captions', async () => {
  const source = member + '\ntitle Extra <img:status.svg>';
  const calls = [];
  const compiled = await compileTextAsync(source, {
    library: async request => library(request),
    image: async ({ source }) => { calls.push(source); return '<svg viewBox="0 0 4 3"/>'; },
  });
  assert.equal(compiled.ok, true);
  assert.deepEqual(calls, ['status.svg']);
  const asset = diagramImageUses(compiled.input).find(row => row.path === 'nodes.0.label');
  assert.match(asset.reference.source, /^archive-image:[a-f0-9]{64}$/);
  assert.equal(compiled.input.images[asset.reference.source].width, 12);
  assert.equal(compiled.input.images['status.svg'].width, 4);
});

test('async document packets use the same archive captures without an explicit image loader', async () => {
  const source = `@startuml\n${member}\n@enduml`;
  const compiled = await compileDocumentSetAsync(source, { library: async request => library(request) });
  assert.equal(compiled.ok, true);
  const expected = compileText(member, { library });
  assert.deepEqual(compiled.input.documents[0].diagram.images, expected.input.images);
});

test('the CLI captures an imported member image before a same-named local file', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-archive-captions-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await Promise.all([
    writeFile(join(directory, 'dispatch.zip'), pack),
    writeFile(join(directory, 'dock-mark.svg'), '<svg viewBox="0 0 2 2"/>'),
    writeFile(join(directory, 'dispatch.ink'), member),
  ]);
  const tool = (args) => run(process.execPath, [cli, ...args], { cwd: directory });
  const model = JSON.parse((await tool(['compile', 'dispatch.ink'])).stdout);
  assert.equal(Object.values(model.images)[0].width, 12);
  await tool(['render', 'dispatch.ink', '--no-metadata', '-o', 'dispatch.svg']);
  assert.equal(await readFile(join(directory, 'dispatch.svg'), 'utf8'), (await render(model)).svg);
});
