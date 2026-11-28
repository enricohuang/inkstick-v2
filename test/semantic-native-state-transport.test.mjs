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
import { getNativeStateViewCapabilities, prepareNativeStateViewArtifacts } from '@inkstick/core';
import { lockerStateWorkspace, stateMachine } from '../examples/semantic/locker-state-machine.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args],
  { input: input === undefined ? undefined : JSON.stringify(input), encoding: 'utf8' });
const renderArgs = directory => ['semantic-render', '-', '--view', 'locker', '--output-dir', directory,
  '--state-machine', JSON.stringify(stateMachine), '--json'];
const sha256 = data => createHash('sha256').update(data).digest('hex');

test('native StateMachine options select the same PNG and bindings through SDK, CLI and MCP', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-state-transport-'));
  const destination = join(directory, 'view');
  const client = new Client({ name: 'Inkstick State rendering', version: '1.0.0' });
  try {
    const workspace = lockerStateWorkspace();
    const options = { stateMachine, renderer: 'excalidraw', format: 'png', regionLayout: 'side-by-side', seed: 37 };
    const expected = await prepareNativeStateViewArtifacts(workspace, 'locker', options);
    const result = run([...renderArgs(destination), '--renderer', options.renderer, '--format', options.format,
      '--region-layout', options.regionLayout, '--seed', String(options.seed)], workspace);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).manifest, expected.manifest);
    const files = new Map(expected.files.map(file => [file.fileName, file.sha256]));
    for (const [name, digest] of files) {
      assert.equal(sha256(await readFile(join(destination, name))), digest);
    }

    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_render',
      arguments: { workspace, view: 'locker', ...options } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent.manifest, expected.manifest);
    assert.deepEqual(new Map(reply.structuredContent.artifacts.map(file => [file.fileName, file.sha256])), files);
    assert.equal(sha256(Buffer.from(reply.content.find(item => item.type === 'image').data, 'base64')), files.get('view.png'));

    const discover = await client.callTool({ name: 'inkstick_notations', arguments: {} });
    assert.deepEqual(discover.structuredContent.nativeSemantics.stateViews, getNativeStateViewCapabilities());
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('invalid or exhausted StateMachine renders leave the destination untouched', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-state-failure-'));
  const destination = join(directory, 'view');
  try {
    const workspace = lockerStateWorkspace();
    const invalid = run([...renderArgs(destination), '--show-operations'], workspace);
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /native-state-option-scope/);
    await assert.rejects(access(destination), { code: 'ENOENT' });

    const exhausted = run([...renderArgs(destination), '--max-state-steps', '200'], workspace);
    assert.equal(exhausted.status, 2);
    assert.match(exhausted.stderr, /native-state-view-budget/);
    await assert.rejects(access(destination), { code: 'ENOENT' });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('StateMachine capability discovery returns its explicit SDK contract', () => {
  const discovery = run(['semantic-capabilities', '--state-views', '--json']);
  assert.equal(discovery.status, 0, discovery.stderr);
  assert.deepEqual(JSON.parse(discovery.stdout), getNativeStateViewCapabilities());
  assert.equal(run(['semantic-capabilities', '--state-views', '--activity-views']).status, 1);
});
