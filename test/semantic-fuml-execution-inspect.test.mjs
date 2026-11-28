import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inspectNativeDocument, NativeFumlActivityExecutor, parseFumlExecutionRequest, SemanticDataError } from '@inkstick/core';
import {
  executionRef, parcelExecutionModel, parcelExecutionOptions, parcelExecutionRequest, parcelInputs,
} from '../examples/semantic/parcel-execution.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (model, request, ...flags) => spawnSync(process.execPath,
  [cli, 'semantic-inspect', '-', '--fuml-execution', JSON.stringify(request), ...flags],
  { input: JSON.stringify(model), encoding: 'utf8' });

test('Activity execution is explicit and matches the standalone executor', () => {
  const model = parcelExecutionModel();
  const plain = inspectNativeDocument(model);
  const direct = new NativeFumlActivityExecutor(model, parcelExecutionOptions).executeBehavior(executionRef('Receive'), parcelInputs);
  const report = inspectNativeDocument(model, { fumlExecution: parcelExecutionRequest });
  assert.equal(plain.fumlExecution, undefined);
  assert.deepEqual(report.facets, plain.facets);
  assert.deepEqual(report.fumlExecution, direct);
});

test('CLI and live MCP return identical execution state, traces and exact outputs', async () => {
  const model = parcelExecutionModel();
  const expected = inspectNativeDocument(model, { fumlExecution: parcelExecutionRequest });
  const result = run(model, parcelExecutionRequest, '--json');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), expected);
  const client = new Client({ name: 'inkstick explicit invocation', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({
      name: 'inkstick_semantic_inspect', arguments: { model, fumlExecution: parcelExecutionRequest },
    });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent, expected);
  } finally {
    await client.close();
  }
});

test('failed route selections keep execution evidence unpublished', () => {
  const model = parcelExecutionModel();
  const { edgeTakePolicy, ...request } = parcelExecutionRequest;
  const result = run(model, request, '--json');
  assert.equal(result.status, 2, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.fumlExecution, undefined);
  assert.ok(report.diagnostics.some(item => item.code === 'fuml-edge-noarg-source-conflict'));
  assert.match(run(model, request).stderr, /--fuml-execution requires --json/);
});

test('invocation requests parse passive data with a strict versioned schema', () => {
  assert.deepEqual(parseFumlExecutionRequest(JSON.stringify(parcelExecutionRequest)), parcelExecutionRequest);
  let read = false;
  const malformed = { ...parcelExecutionRequest, get extra() { read = true; return true; } };
  assert.throws(() => parseFumlExecutionRequest(malformed), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'non-passive-fuml-execution');
  assert.equal(read, false);
  assert.throws(() => parseFumlExecutionRequest({ ...parcelExecutionRequest, stepLimit: 8 }), error =>
    error instanceof SemanticDataError && error.diagnostics[0].code === 'invalid-fuml-execution-request');
});
