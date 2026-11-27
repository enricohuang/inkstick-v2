import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inspectNativeDocument, NativePinIndex } from '@inkstick/core';
import { parcelActionModel, parcelNodeRequests } from '../examples/semantic/parcel-action-queries.mjs';
import { parcelConditionalModel, parcelLoopModel } from '../examples/semantic/parcel-structured-checks.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (model, ...flags) => spawnSync(process.execPath, [cli, 'semantic-inspect', '-', ...flags],
  { input: JSON.stringify(model), encoding: 'utf8' });

test('selected Loop and Conditional reports agree with CLI while default inspection stays passive', () => {
  for (const [model, options, flag, key] of [
    [parcelLoopModel(), { loopChecks: true }, '--loop-checks', 'loops'],
    [parcelConditionalModel(), { conditionalChecks: true }, '--conditional-checks', 'conditionals'],
  ]) {
    assert.equal(inspectNativeDocument(model)[key], undefined);
    const expected = inspectNativeDocument(model, options);
    const result = run(model, '--json', flag);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(expected[key].status, 'pass-facet');
    assert.deepEqual(JSON.parse(result.stdout), expected);
  }
});

test('Pin and node-query selections agree across SDK, CLI and live MCP', async () => {
  const model = parcelActionModel();
  const options = { pinChecks: true, nodeQueries: parcelNodeRequests };
  const expected = inspectNativeDocument(model, options);
  const index = new NativePinIndex(model);
  assert.deepEqual(expected.pins, index.inspect());
  assert.deepEqual(expected.nodeQueries, index.queryMany(parcelNodeRequests));
  const result = run(model, '--json', '--pin-checks', '--node-queries', JSON.stringify(parcelNodeRequests));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), expected);

  const client = new Client({ name: 'inkstick structured Activity checks', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_inspect', arguments: { model, ...options } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent, expected);
  } finally {
    await client.close();
  }
});

test('an unsupported node query leaves the report without a partial node array', () => {
  const requests = [...parcelNodeRequests, { ...parcelNodeRequests[0], query: 'execute' }];
  const report = inspectNativeDocument(parcelActionModel(), { nodeQueries: requests, pinChecks: true });
  assert.equal(report.status, 'inconclusive');
  assert.equal(report.nodeQueries, undefined);
  assert.equal(report.pins.status, 'pass-facet');
  assert.ok(report.diagnostics.some(item => item.path === '/options/nodeQueries/4/query'));
});

test('structured report flags require strict Boolean SDK options and CLI JSON output', () => {
  const model = parcelActionModel();
  for (const [key, flag] of [
    ['pinChecks', '--pin-checks'], ['loopChecks', '--loop-checks'], ['conditionalChecks', '--conditional-checks'],
  ]) {
    const report = inspectNativeDocument(model, { [key]: 'true' });
    assert.equal(report.status, 'rejected');
    assert.equal(report.diagnostics[0].category, 'malformed-transport');
    assert.equal(report.diagnostics[0].path, '/options/' + key);
    const result = run(model, flag);
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(flag + ' requires --json'));
  }
});
