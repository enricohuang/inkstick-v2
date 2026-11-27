import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inspectNativeDocument, inspectUml22Assembly, inspectUmlMetamodelSource } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/semantic/uml22-class.source.json', import.meta.url)));
const query = query => ({ ...source, query });

test('source inspection returns the same qualified Class declaration and inherited fields', () => {
  const result = inspectNativeDocument(source);
  assert.deepEqual(result, inspectUmlMetamodelSource(source));
  assert.equal(result.status, 'partial');
  assert.equal(result.metadataOnly, true);
  assert.deepEqual(result.classifier.declaration.identity, source.query.reference);
  assert.ok(result.classifier.properties.some(item => item.name === 'name'));
  assert.equal(result.runtimeAssembledModelAdmission, false);
});

test('an ambiguous source name reports the need for qualified metadata', () => {
  const result = inspectNativeDocument(query({ kind: 'classifier', name: 'Class' }));
  assert.equal(result.status, 'rejected');
  assert.equal(result.diagnostics[0].code, 'source-classifier-name-unavailable');
  assert.equal(result.classifier, undefined);
});

test('source checks preserve separate native source and result redefinitions', () => {
  const report = inspectUml22Assembly('L1');
  const inspected = inspectNativeDocument(query({ kind: 'assembly-checks', level: 'L1' }));
  assert.deepEqual(inspected.assemblyChecks, report);
  assert.ok(report.redefinitions.some(item => item.stage === 'source'));
  assert.ok(report.redefinitions.some(item => item.stage === 'result'));
  assert.ok(report.redefinitions.every(item => item.contextInterpretation === '2.2-exists-context-exists-parent'));
  assert.equal(inspected.status, report.status === 'invalid' ? 'rejected' : 'inconclusive');
  assert.ok(report.pendingRequired.length);
});

test('source result and traversal work can be exhausted without a partial document', () => {
  const result = inspectNativeDocument(query({ kind: 'dependencies' }), { maxClassifierSteps: 1 });
  assert.equal(result.status, 'inconclusive');
  assert.equal(result.dependencies, undefined);
  assert.equal(result.diagnostics[0].code, 'source-query-budget-exhausted');
});

test('model inspections and source inspections reject parameters for the other format', () => {
  const result = inspectNativeDocument(source, { redefinitionChecks: true });
  assert.equal(result.status, 'rejected');
  assert.ok(result.diagnostics.some(item => item.code === 'source-inspection-option-unavailable'));
  let read = false;
  const request = {
    ...source,
    get query() { read = true; return source.query; },
  };
  assert.equal(inspectUmlMetamodelSource(request).status, 'rejected');
  assert.equal(read, false);
});

test('CLI and live stdio MCP match the SDK metadata report', async () => {
  const sdk = inspectNativeDocument(source);
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const run = spawnSync(process.execPath, [cli, 'semantic-inspect', '-', '--json'],
    { input: JSON.stringify(source), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), sdk);
  const client = new Client({ name: 'inkstick source metadata', version: '1.0.0' });
  try {
    const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_inspect', arguments: { model: source } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent, sdk);
  } finally {
    await client.close();
  }
});
