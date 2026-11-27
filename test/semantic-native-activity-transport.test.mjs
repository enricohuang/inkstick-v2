import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { getNativeActivityViewCapabilities, prepareNativeActivityViewArtifacts } from '@inkstick/core';
import { activity, parcelActivityWorkspace } from '../examples/semantic/parcel-activity-view.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args],
  { input: input === undefined ? undefined : JSON.stringify(input), encoding: 'utf8' });
const renderArgs = directory => ['semantic-render', '-', '--view', 'details', '--output-dir', directory,
  '--activity', JSON.stringify(activity), '--json'];
const hash = data => createHash('sha256').update(data).digest('hex');

test('native Activity selection publishes the same hashed files through SDK, CLI and MCP', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-activity-transport-'));
  const destination = join(directory, 'view');
  const client = new Client({ name: 'inkstick Activity rendering', version: '1.0.0' });
  try {
    const workspace = parcelActivityWorkspace();
    const options = { activity, direction: 'right', renderer: 'excalidraw', format: 'png', seed: 79 };
    const expected = await prepareNativeActivityViewArtifacts(workspace, 'details', options);
    const result = run([...renderArgs(destination), '--direction', options.direction, '--renderer', options.renderer,
      '--format', options.format, '--seed', String(options.seed)], workspace);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).manifest, expected.manifest);
    for (const file of expected.files) {
      assert.equal(hash(await readFile(join(destination, file.fileName))), file.sha256);
    }
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({
      name: 'inkstick_semantic_render', arguments: { workspace, view: 'details', ...options },
    });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent.manifest, expected.manifest);
    const hashes = new Map(reply.structuredContent.artifacts.map(file => [file.fileName, file.sha256]));
    assert.deepEqual(hashes, new Map(expected.files.map(file => [file.fileName, file.sha256])));
    assert.equal(hash(Buffer.from(reply.content.find(item => item.type === 'image').data, 'base64')),
      hashes.get('view.png'));
    const capabilities = await client.callTool({ name: 'inkstick_notations', arguments: {} });
    assert.deepEqual(capabilities.structuredContent.nativeSemantics.activityViews, getNativeActivityViewCapabilities());
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('native Activity render failures publish no output directory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-activity-failure-'));
  const destination = join(directory, 'view');
  try {
    const workspace = parcelActivityWorkspace();
    const rejected = run([...renderArgs(destination), '--show-operations'], workspace);
    assert.equal(rejected.status, 1);
    assert.match(rejected.stderr, /native-activity-option-scope/);
    await assert.rejects(access(destination), { code: 'ENOENT' });
    const limited = run([...renderArgs(destination), '--max-activity-steps', '100'], workspace);
    assert.equal(limited.status, 2);
    assert.match(limited.stderr, /native-activity-view-budget/);
    await assert.rejects(access(destination), { code: 'ENOENT' });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('CLI Activity capability discovery is explicit and mutually exclusive', () => {
  const discovery = run(['semantic-capabilities', '--activity-views', '--json']);
  assert.equal(discovery.status, 0);
  assert.deepEqual(JSON.parse(discovery.stdout), getNativeActivityViewCapabilities());
  assert.equal(run(['semantic-capabilities', '--class-views', '--activity-views']).status, 1);
});
