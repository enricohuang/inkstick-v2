import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inspectNativeDocument, NativeActivityIndex } from '@inkstick/core';
import { parcelActivityModel } from '../examples/semantic/parcel-activity-inspection.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (model, ...flags) => spawnSync(process.execPath, [cli, 'semantic-inspect', '-', ...flags],
  { input: JSON.stringify(model), encoding: 'utf8' });

test('requested Activity reports compose with the existing passive model facets', () => {
  const model = parcelActivityModel();
  const plain = inspectNativeDocument(model);
  assert.deepEqual(inspectNativeDocument(model, { activityChecks: false, controlNodeChecks: false }), plain);
  assert.equal(plain.activities, undefined);
  for (const options of [{ activityChecks: true }, { controlNodeChecks: true }]) {
    const view = inspectNativeDocument(model, options);
    assert.equal(view.status, 'partial');
    assert.deepEqual(view.facets, plain.facets);
    assert.deepEqual(view.activities, new NativeActivityIndex(model, options).inspect());
  }
});

test('selected control checks set the CLI exit code and preserve rule diagnostics', () => {
  const model = parcelActivityModel();
  model.resources[0].elements.find(item => item.id === 'begin').properties.source = [{ ref: 'finish' }];
  const checked = run(model, '--json', '--control-node-checks');
  assert.equal(checked.status, 1, checked.stderr);
  const report = JSON.parse(checked.stdout);
  assert.equal(report.status, 'rejected');
  assert.ok(report.diagnostics.some(item => item.code === 'FinalNode-no_outgoing_edges'));
  assert.deepEqual(report, inspectNativeDocument(model, { controlNodeChecks: true }));
  const missingJson = run(model, '--control-node-checks');
  assert.equal(missingJson.status, 1);
  assert.match(missingJson.stderr, /--control-node-checks requires --json/);
});

test('Activity inspection options are strict Booleans with located diagnostics', () => {
  const model = parcelActivityModel();
  for (const [key, code] of [
    ['activityChecks', 'invalid-activity-check-option'],
    ['controlNodeChecks', 'invalid-control-node-check-option'],
  ]) {
    const report = inspectNativeDocument(model, { [key]: 'true' });
    assert.equal(report.status, 'rejected');
    assert.equal(report.diagnostics[0].category, 'malformed-transport');
    assert.equal(report.diagnostics[0].path, '/options/' + key);
    assert.equal(report.diagnostics[0].code, code);
  }
});

test('CLI and live stdio MCP return the same selected Activity report as the SDK', async () => {
  const model = parcelActivityModel();
  const options = { controlNodeChecks: true };
  const sdk = inspectNativeDocument(model, options);
  const standard = run(model, '--json', '--control-node-checks');
  assert.equal(standard.status, 0, standard.stderr);
  assert.deepEqual(JSON.parse(standard.stdout), sdk);
  const client = new Client({ name: 'inkstick Activity report', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_inspect', arguments: { model, ...options } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent, sdk);
  } finally {
    await client.close();
  }
});
