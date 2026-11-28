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
import { getNativeStaticValidationCapabilities, prepareNativeStaticValidationArtifacts } from '@inkstick/core';
import { parcelOperationsWorkspace, selections } from '../examples/semantic/parcel-operations-workspace.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args],
  { input: input === undefined ? undefined : JSON.stringify(input), encoding: 'utf8' });
const sha = content => createHash('sha256').update(content).digest('hex');
const json = value => JSON.parse(JSON.stringify(value));
const args = (output, options) => ['semantic-inspect', '-', '--static-validation', JSON.stringify(options), '--json', '--output-dir', output];

test('static validation returns the same canonical report and hashed files through SDK, CLI and MCP', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-static-validation-'));
  const output = join(scratch, 'validated');
  const client = new Client({ name: 'native static validation', version: '1.0.0' });
  try {
    const workspace = parcelOperationsWorkspace();
    const options = { selections, sourceName: 'operations.workspace.json' };
    const expected = prepareNativeStaticValidationArtifacts(workspace, options);
    const response = run(args(output, options), workspace);
    assert.equal(response.status, 0, response.stderr);
    const cliData = JSON.parse(response.stdout);
    assert.deepEqual(cliData.report, json(expected.report));
    assert.deepEqual(cliData.manifest, expected.manifest);
    assert.equal(cliData.directory, output);
    for (const file of expected.files) {
      assert.equal(sha(await readFile(join(output, file.fileName))), file.sha256);
    }
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const result = await client.callTool({
      name: 'inkstick_semantic_inspect', arguments: { model: workspace, staticValidation: options },
    });
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent.report, json(expected.report));
    assert.deepEqual(result.structuredContent.manifest, expected.manifest);
    const payloads = result.content.filter(item => item.type === 'resource');
    assert.deepEqual(payloads.map(item => sha(item.resource.text)), expected.files.map(file => file.sha256));
    const discover = await client.callTool({ name: 'inkstick_notations', arguments: {} });
    assert.deepEqual(discover.structuredContent.nativeSemantics.staticValidation, getNativeStaticValidationCapabilities());
  } finally {
    await client.close();
    await rm(scratch, { force: true, recursive: true });
  }
});

test('static validation budget failures publish neither CLI directories nor MCP resources', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-static-refusal-'));
  const output = join(scratch, 'validated');
  const client = new Client({ name: 'validation refusal', version: '1.0.0' });
  try {
    const workspace = parcelOperationsWorkspace();
    const options = { maxValidationSteps: 10, sourceName: 'operations.workspace.json' };
    const response = run(args(output, options), workspace);
    assert.equal(response.status, 2, response.stderr);
    const failure = JSON.parse(response.stdout);
    assert.equal(failure.report.status, 'inconclusive');
    assert.equal(failure.manifest, undefined);
    await assert.rejects(access(output), { code: 'ENOENT' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const result = await client.callTool({
      name: 'inkstick_semantic_inspect', arguments: { model: workspace, staticValidation: options },
    });
    assert.equal(result.isError, true);
    assert.deepEqual(result.structuredContent, failure);
    assert.deepEqual(result.content.map(item => item.type), ['text']);
    const conflict = await client.callTool({
      name: 'inkstick_semantic_inspect', arguments: { model: workspace, staticValidation: options, diagramRules: true },
    });
    assert.equal(conflict.isError, true);
    assert.equal(conflict.structuredContent.report.diagnostics[0].code, 'native-static-validation-option-scope');
  } finally {
    await client.close();
    await rm(scratch, { force: true, recursive: true });
  }
});

test('static validation discovery uses the selected native contract', () => {
  const response = run(['semantic-capabilities', '--static-validation-capabilities', '--json']);
  assert.equal(response.status, 0, response.stderr);
  assert.deepEqual(JSON.parse(response.stdout), getNativeStaticValidationCapabilities());
  assert.equal(run(['semantic-capabilities', '--static-validation-capabilities', '--timing-views']).status, 1);
});
