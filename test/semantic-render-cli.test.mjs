import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { prepareNativeClassViewArtifacts, serializeUmlWorkspaceJson } from '@inkstick/core';
import { libraryAssociationWorkspace } from '../examples/semantic/library-association-view.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const root = await mkdtemp(join(tmpdir(), 'inkstick-native-view-test-'));
const workspace = libraryAssociationWorkspace();
const source = serializeUmlWorkspaceJson(workspace);
const input = join(root, 'workspace.json');
await writeFile(input, source);
test.after(() => rm(root, { recursive: true, force: true }));

const run = (args, stdin) => spawnSync(process.execPath, [cli, ...args], { input: stdin, encoding: 'utf8' });
const render = (file, target, flags = [], stdin) => run([
  'semantic-render', file, '--view', 'loan-details', '--output-dir', target, '--show-associations', '--json', ...flags,
], stdin);

test('CLI writes the same SVG and sidecars as the SDK into a new directory', async () => {
  const target = join(root, 'svg');
  const reply = render(input, target);
  assert.equal(reply.status, 0, reply.stderr);
  const command = JSON.parse(reply.stdout);
  const sdk = await prepareNativeClassViewArtifacts(workspace, 'loan-details', { showAssociations: true });
  assert.equal(command.directory, target);
  assert.deepEqual(command.manifest, sdk.manifest);
  for (const file of sdk.files) {
    assert.deepEqual(await readFile(join(target, file.fileName)), Buffer.from(file.content, file.encoding));
  }
});

test('stdin supports PNG and the measured UMLDI sidecars', async () => {
  const target = join(root, 'png-umldi');
  const urn = 'urn:example:command-line-measurement';
  const reply = render('-', target, ['--format', 'png', '--renderer', 'excalidraw', '--umldi',
    JSON.stringify({ resource: urn, diagramId: 'Measurements' })], source);
  assert.equal(reply.status, 0, reply.stderr);
  const manifest = JSON.parse(reply.stdout).manifest;
  assert.equal(manifest.imageFormat, 'png');
  assert.equal(manifest.renderer, 'excalidraw');
  assert.deepEqual(manifest.umlDi.diagram, { resource: urn, ref: 'Measurements' });
  const png = await readFile(join(target, 'view.png'));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const bindings = JSON.parse(await readFile(join(target, 'diagram-bindings.json'), 'utf8'));
  assert.equal(bindings.bindings.relationships.find(item => item.kind === 'end-role').element.ref, 'bookEnd');
});

test('failed projection publishes no output directory and reports a located diagnostic', async () => {
  const target = join(root, 'inconclusive');
  const reply = render(input, target, ['--max-association-steps', '1']);
  assert.equal(reply.status, 2, reply.stderr);
  const rejected = JSON.parse(reply.stderr);
  assert.equal(rejected.status, 'inconclusive');
  assert.equal(rejected.diagnostics[0].code, 'native-association-view-budget');
  assert.equal((await readdir(root)).includes('inconclusive'), false);
});

test('existing artifact directories are preserved', async () => {
  const target = join(root, 'same-dir');
  assert.equal(render(input, target).status, 0);
  const original = await readFile(join(target, 'manifest.json'), 'utf8');
  const second = render(input, target, ['--format', 'png']);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /already exists/);
  assert.equal(await readFile(join(target, 'manifest.json'), 'utf8'), original);
  assert.equal((await readdir(target)).includes('view.png'), false);
});

test('CLI discovery reports implemented Class and measured UMLDI options', () => {
  const capabilities = run(['semantic-capabilities', '--class-views', '--json']);
  assert.equal(capabilities.status, 0, capabilities.stderr);
  assert.equal(JSON.parse(capabilities.stdout).associations.option, 'showAssociations');
  const umldi = run(['semantic-capabilities', '--structural-umldi-capabilities', '--json']);
  assert.equal(umldi.status, 0, umldi.stderr);
  assert.equal(JSON.parse(umldi.stdout).cliOption, '--umldi');
  assert.deepEqual(JSON.parse(umldi.stdout).artifacts, ['diagram.json', 'diagram-bindings.json']);
});
