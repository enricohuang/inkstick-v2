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
  getNativeSequenceViewCapabilities, prepareNativeSequenceViewArtifacts, projectNativeSequenceView,
} from '@inkstick/core';
import { interaction, lockerSequenceWorkspace } from '../examples/semantic/locker-sequence-view.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args],
  { input: input === undefined ? undefined : JSON.stringify(input), encoding: 'utf8' });
const renderArgs = output => ['semantic-render', '-', '--view', 'pickup', '--output-dir', output,
  '--interaction', JSON.stringify(interaction), '--json'];
const sha = data => createHash('sha256').update(data).digest('hex');

test('explicit native Sequence bundles agree across SDK, CLI and MCP surface', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-sequence-transport-'));
  const output = join(scratch, 'pickup');
  const client = new Client({ name: 'native Sequence test', version: '1.0.0' });
  try {
    const workspace = lockerSequenceWorkspace();
    const options = { interaction, renderer: 'excalidraw', format: 'png', seed: 37 };
    const expected = await prepareNativeSequenceViewArtifacts(workspace, 'pickup', options);
    const cliResult = run([...renderArgs(output), '--format', options.format, '--renderer', options.renderer,
      '--seed', String(options.seed)], workspace);
    assert.equal(cliResult.status, 0, cliResult.stderr);
    assert.deepEqual(JSON.parse(cliResult.stdout).manifest, expected.manifest);
    for (const file of expected.files) {
      assert.equal(sha(await readFile(join(output, file.fileName))), file.sha256);
    }
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_render', arguments: { workspace, view: 'pickup', ...options } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent.manifest, expected.manifest);
    const image = reply.content.find(item => item.type === 'image');
    assert.equal(sha(Buffer.from(image.data, 'base64')), expected.files[0].sha256);
    const notation = await client.callTool({ name: 'inkstick_notations', arguments: {} });
    assert.deepEqual(notation.structuredContent.nativeSemantics.sequenceViews, getNativeSequenceViewCapabilities());
  } finally {
    await client.close();
    await rm(scratch, { force: true, recursive: true });
  }
});

test('invalid options and an exhausted Sequence work counter leave no partial output', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-sequence-refusal-'));
  const output = join(scratch, 'pickup');
  try {
    const workspace = lockerSequenceWorkspace();
    const wrong = run([...renderArgs(output), '--show-operations'], workspace);
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /native-sequence-option-scope/);
    await assert.rejects(access(output), { code: 'ENOENT' });
    const steps = projectNativeSequenceView(workspace, 'pickup', { interaction }).work.usedInteractionSteps - 1;
    const limited = run([...renderArgs(output), '--max-interaction-steps', String(steps)], workspace);
    assert.equal(limited.status, 2);
    assert.match(limited.stderr, /native-sequence-budget/);
    await assert.rejects(access(output), { code: 'ENOENT' });
  } finally {
    await rm(scratch, { force: true, recursive: true });
  }
});

test('Sequence discovery agrees with the SDK and keeps selectors exclusive', () => {
  const result = run(['semantic-capabilities', '--sequence-views', '--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), getNativeSequenceViewCapabilities());
  assert.equal(run(['semantic-capabilities', '--sequence-views', '--state-views']).status, 1);
});
