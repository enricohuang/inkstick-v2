import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inspectNativeDocument, NativeOwnershipRepository, NativePackageMergeIndex, SemanticDataError } from '@inkstick/core';
import { parcelMergeModel, parcelRef, parcelTraitRequest } from '../examples/semantic/parcel-package-merge.mjs';

const { receiving, merged } = parcelTraitRequest[0];
const characteristic = (model = parcelMergeModel()) => new NativePackageMergeIndex(model).matchedCharacteristics(receiving, merged);
const fails = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('the native index orders Package dependencies and exposes both characteristic sources', () => {
  const original = parcelMergeModel();
  const immutable = structuredClone(original);
  const index = new NativePackageMergeIndex(original);
  assert.deepEqual(index.dependencyOrder(parcelRef('Dispatch')), [parcelRef('Routing'), parcelRef('Dispatch')]);
  const view = index.matchedCharacteristics(receiving, merged);
  assert.equal(view.characteristics.lower, '1');
  assert.equal(view.characteristics.upper, '*');
  assert.equal(view.characteristics.isDerived, true);
  assert.equal(view.characteristics.isReadOnly, false);
  assert.equal(view.fullPackageMergeSemantics, false);
  assert.deepEqual(view.receiving, receiving);
  assert.deepEqual(view.merged, merged);
  assert.deepEqual(original, immutable);
});

test('the exact-copy rule retains the same native Record’s characteristics', () => {
  const index = new NativePackageMergeIndex(parcelMergeModel());
  const result = index.matchedCharacteristics(merged, merged);
  assert.deepEqual(result.characteristics, result.receivingTraits);
  assert.equal(result.characteristics.visibility, 'private');
});

test('repository edits refresh the index once a new model revision is admitted', () => {
  const repo = new NativeOwnershipRepository(parcelMergeModel());
  const before = repo.packageMerges();
  const transaction = repo.beginTransaction();
  transaction.renameElement(merged.resource, merged.ref, 'revised capacity');
  transaction.commit();
  assert.notEqual(repo.packageMerges(), before);
  assert.throws(() => repo.packageMerges().matchedCharacteristics(receiving, merged), fails('package-merge-pair-not-matching'));
  assert.equal(before.matchedCharacteristics(receiving, merged).name, 'capacity');
});

test('the native query suggests neither a matching pair nor a metatype coercion', () => {
  const index = new NativePackageMergeIndex(parcelMergeModel());
  assert.throws(() => index.matchedCharacteristics(receiving, parcelRef('Route')), fails('package-merge-pair-not-matching'));
  assert.throws(() => index.matchedCharacteristics(parcelRef('Dispatch'), parcelRef('Routing')),
    fails('package-merge-trait-kind-unavailable'));
});

test('invalid trait pairs issue a located refusal without a partial array', () => {
  const model = parcelMergeModel();
  const report = inspectNativeDocument(model, { packageMergeTraits: [...parcelTraitRequest, {
    receiving: parcelRef('Route'), merged,
  }] });
  assert.equal(report.status, 'rejected');
  assert.equal(report.packageMergeTraits, undefined);
  assert.equal(report.diagnostics.at(-1).elementId, 'Route');
  assert.equal(report.diagnostics.at(-1).code, 'package-merge-pair-not-matching');
});

test('CLI and live MCP return the same native characteristics and report as the SDK', async () => {
  const model = parcelMergeModel();
  const options = { packageMergeTraits: parcelTraitRequest };
  const expected = inspectNativeDocument(model, options);
  assert.deepEqual(expected.packageMergeTraits, [characteristic(model)]);
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const response = spawnSync(process.execPath, [cli, 'semantic-inspect', '-', '--json',
    '--package-merge-traits', JSON.stringify(parcelTraitRequest)], { input: JSON.stringify(model), encoding: 'utf8' });
  assert.equal(response.status, 0, response.stderr);
  assert.deepEqual(JSON.parse(response.stdout), expected);
  const client = new Client({ name: 'inkstick package merge inspection', version: '1.0.0' });
  try {
    const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
    const reply = await client.callTool({ name: 'inkstick_semantic_inspect', arguments: { model, ...options } });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent, expected);
  } finally {
    await client.close();
  }
});
