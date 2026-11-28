import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  getNativeTimingViewCapabilities, prepareNativeTimingViewArtifacts, projectNativeTimingView,
} from '@inkstick/core';
import { interaction, lockerTimingViewWorkspace } from '../examples/semantic/locker-timing-view.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args],
  { input: input === undefined ? undefined : JSON.stringify(input), encoding: 'utf8' });
const renderArgs = output => [
  'semantic-render', '-', '--view', 'pickup-timing', '--output-dir', output, '--interaction', JSON.stringify(interaction),
];
const sha = data => createHash('sha256').update(data).digest('hex');

test('one explicit Interaction selector publishes the same Timing image and exact sidecars through SDK, CLI and MCP', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-timing-transport-'));
  const output = join(scratch, 'chart');
  const client = new Client({ name: 'native Timing test', version: '1.0.0' });
  try {
    const workspace = lockerTimingViewWorkspace();
    const options = { interaction, renderer: 'excalidraw', format: 'png', seed: 37 };
    const expected = await prepareNativeTimingViewArtifacts(workspace, 'pickup-timing', options);
    const cliResult = run([...renderArgs(output), '--format', options.format, '--renderer', options.renderer,
      '--seed', String(options.seed), '--json'], workspace);
    assert.equal(cliResult.status, 0, cliResult.stderr);
    assert.deepEqual(JSON.parse(cliResult.stdout).manifest, expected.manifest);
    for (const file of expected.files) {
      assert.equal(sha(await readFile(join(output, file.fileName))), file.sha256);
    }
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_render', arguments: { workspace, view: 'pickup-timing', ...options } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent.manifest, expected.manifest);
    assert.equal(sha(Buffer.from(reply.content.find(item => item.type === 'image').data, 'base64')), expected.files[0].sha256);
    const notation = await client.callTool({ name: 'inkstick_notations', arguments: {} });
    assert.deepEqual(notation.structuredContent.nativeSemantics.timingViews, getNativeTimingViewCapabilities());
  } finally {
    await client.close();
    await rm(scratch, { force: true, recursive: true });
  }
});

test('invalid sample and exhausted Timing work output no bundle', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-timing-refusal-'));
  const output = join(scratch, 'chart');
  try {
    const workspace = lockerTimingViewWorkspace();
    const steps = projectNativeTimingView(workspace, 'pickup-timing', { interaction }).work.usedInteractionSteps - 1;
    const limited = run([...renderArgs(output), '--max-interaction-steps', String(steps), '--json'], workspace);
    assert.equal(limited.status, 2);
    assert.match(limited.stderr, /native-timing-view-budget/);
    await assert.rejects(access(output), { code: 'ENOENT' });
    workspace.views[0].timingView.samples[1].at = '9007199254741003.125';
    const invalid = run([...renderArgs(output), '--json'], workspace);
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /native-timing-sample-window/);
    await assert.rejects(access(output), { code: 'ENOENT' });
  } finally {
    await rm(scratch, { force: true, recursive: true });
  }
});

test('Timing capability and human-readable selection identify the actual view family', async () => {
  const result = run(['semantic-capabilities', '--timing-views', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), getNativeTimingViewCapabilities());
  assert.equal(run(['semantic-capabilities', '--sequence-views', '--timing-views']).status, 1);
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-timing-display-'));
  try {
    const render = run(renderArgs(join(scratch, 'chart')), lockerTimingViewWorkspace());
    assert.equal(render.status, 0, render.stderr);
    assert.match(render.stdout, /^Native Timing view bundle/);
  } finally {
    await rm(scratch, { force: true, recursive: true });
  }
});
