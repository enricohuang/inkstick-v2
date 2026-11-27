import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inspectNativeDocument, NativeFumlValueEvaluator } from '@inkstick/core';
import { parcelLiteralModel, parcelLiteralRequest } from '../examples/semantic/parcel-literals.mjs';
import { parcelValueModel, parcelValueRequest } from '../examples/semantic/parcel-values.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (model, request, ...flags) => spawnSync(process.execPath,
  [cli, 'semantic-inspect', '-', '--fuml-evaluations', JSON.stringify(request), ...flags],
  { input: JSON.stringify(model), encoding: 'utf8' });

test('literal evaluation is explicit and preserves default passively inspected facets', () => {
  const model = parcelLiteralModel();
  const plain = inspectNativeDocument(model);
  const { values, ...environment } = parcelLiteralRequest;
  const selected = inspectNativeDocument(model, { fumlEvaluations: parcelLiteralRequest });
  assert.equal(plain.fumlEvaluations, undefined);
  assert.deepEqual(selected.facets, plain.facets);
  assert.deepEqual(selected.fumlEvaluations, new NativeFumlValueEvaluator(model, environment).evaluateMany(values));
});

test('CLI and live MCP match the SDK fUML structured evaluation report', async () => {
  const model = parcelValueModel();
  const options = { fumlEvaluations: parcelValueRequest };
  const expected = inspectNativeDocument(model, options);
  assert.deepEqual(expected.fumlEvaluations.map(item => item.value.kind), ['DataValue', 'EnumerationValue']);
  const result = run(model, parcelValueRequest, '--json');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), expected);
  const client = new Client({ name: 'inkstick fUML evaluation', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_inspect', arguments: { model, ...options } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent, expected);
  } finally {
    await client.close();
  }
});

test('invalid or unaffordable fUML selections yield located diagnostics and no results', () => {
  const model = parcelLiteralModel();
  const malformed = inspectNativeDocument(model, { fumlEvaluations: { ...parcelLiteralRequest, values: 'invalid' } });
  assert.equal(malformed.status, 'rejected');
  assert.ok(malformed.diagnostics.some(item => item.code === 'invalid-fuml-request'));
  const limited = run(model, { ...parcelLiteralRequest, maxTraceEvents: 5 }, '--json');
  assert.equal(limited.status, 2, limited.stderr);
  const report = JSON.parse(limited.stdout);
  assert.equal(report.fumlEvaluations, undefined);
  assert.ok(report.diagnostics.some(item => item.code === 'fuml-trace-budget-exhausted'));
  assert.match(run(model, parcelLiteralRequest).stderr, /--fuml-evaluations requires --json/);
});
