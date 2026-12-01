import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inspectNativeDocument, NativeFumlLocusEvaluator, NativeFumlValueEvaluator } from '@inkstick/core';
import { parcelLiteralModel, parcelLiteralRequest } from '../examples/semantic/parcel-literals.mjs';
import { parcelValueModel, parcelValueRequest } from '../examples/semantic/parcel-values.mjs';
import { parcelLocusModel, parcelLocusRequest } from '../examples/semantic/parcel-locus.mjs';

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
    const { tools } = await client.listTools();
    const inspection = tools.find(tool => tool.name === 'inkstick_semantic_inspect');
    const { fumlEvaluations, fumlExecution } = inspection.inputSchema.properties;
    assert.deepEqual(fumlEvaluations.required, ['profile', 'values']);
    assert.deepEqual(fumlExecution.required, ['profile', 'behavior', 'locus']);
    assert.deepEqual(fumlExecution.properties.edgeTakePolicy.enum, ['pdf-1.4-noarg', 'xmi-1.4-noarg']);
    assert.equal(fumlExecution.properties.scheduling.properties.nodeOrder.maxItems, 1024);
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

test('CLI and live MCP share the explicit locus report and allocated identities', async () => {
  const model = parcelLocusModel();
  const { values, ...environment } = parcelLocusRequest;
  const direct = new NativeFumlLocusEvaluator(model, environment).evaluateMany(values);
  const options = { fumlEvaluations: parcelLocusRequest };
  const sdk = inspectNativeDocument(model, options);
  assert.deepEqual(sdk.fumlLocus, direct.locus);
  assert.deepEqual(sdk.fumlEvaluations, direct.evaluations);
  const result = run(model, parcelLocusRequest, '--json');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), sdk);
  const client = new Client({ name: 'inkstick explicit locus', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_inspect', arguments: { model, ...options } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent, sdk);
  } finally {
    await client.close();
  }
});

test('an exhausted locus reports the limit without staged results', () => {
  const report = inspectNativeDocument(parcelLocusModel(), {
    fumlEvaluations: { ...parcelLocusRequest, locus: { ...parcelLocusRequest.locus, maxObjects: 1 } },
  });
  assert.equal(report.status, 'inconclusive');
  assert.ok(report.diagnostics.some(item => item.code === 'fuml-locus-object-budget-exhausted'));
  assert.equal(report.fumlLocus, undefined);
  assert.equal(report.fumlEvaluations, undefined);
});
