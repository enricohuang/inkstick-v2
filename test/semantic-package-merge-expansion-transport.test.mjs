import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inspectNativeDocument, NativePackageMergeIndex } from '@inkstick/core';
import { parcelExpansionModel } from '../examples/semantic/parcel-package-expansion.mjs';
import { parcelRef } from '../examples/semantic/parcel-package-merge.mjs';

const receiving = parcelRef('Dispatch');
const requests = [
  receiving,
  { receiving, mode: 'normalize', typeChoices: [{ element: parcelRef('publicCapacity'), type: parcelRef('Measurement') }] },
];

test('the inspection query preserves copy and normalization order and selected Type evidence', () => {
  const source = parcelExpansionModel();
  const before = structuredClone(source);
  const inspect = inspectNativeDocument(source, { packageMergeExpansions: requests });
  const index = new NativePackageMergeIndex(source);
  assert.deepEqual(inspect.packageMergeExpansions, [
    index.expand(receiving),
    index.normalize(receiving, { typeChoices: requests[1].typeChoices }),
  ]);
  assert.equal(inspect.packageMergeExpansions[1].receivingIdentitiesPreserved, true);
  assert.deepEqual(source, before);
});

test('explicit expansion query batches return a diagnostic without earlier partial results', () => {
  const model = parcelExpansionModel();
  const report = inspectNativeDocument(model, {
    packageMergeExpansions: [requests[0], parcelRef('Missing')],
  });
  assert.equal(report.status, 'rejected');
  assert.equal(report.packageMergeExpansions, undefined);
  assert.equal(report.diagnostics.at(-1).elementId, 'Missing');
});

test('the actual CLI and live MCP preserve the SDK report for both result modes', async () => {
  const model = parcelExpansionModel();
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const response = spawnSync(process.execPath, [
    cli, 'semantic-inspect', '-', '--json', '--package-merge-expansions', JSON.stringify(requests),
  ], { input: JSON.stringify(model), encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  assert.equal(response.status, 0, response.stderr);
  const expected = inspectNativeDocument(model, { packageMergeExpansions: requests });
  assert.deepEqual(JSON.parse(response.stdout), expected);
  const client = new Client({ name: 'inkstick package expansion', version: '1.0.0' });
  try {
    const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const result = await client.callTool({
      name: 'inkstick_semantic_inspect',
      arguments: { model, packageMergeExpansions: requests },
    });
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent, expected);
  } finally {
    await client.close();
  }
});
