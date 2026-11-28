import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  getNativeStaticValidationCapabilities, inspectNativeStaticWorkspace, prepareNativeStaticValidationArtifacts,
} from '@inkstick/core';
import { parcelOperationsWorkspace, selections } from '../examples/semantic/parcel-operations-workspace.mjs';

const sha = content => createHash('sha256').update(content, 'utf8').digest('hex');

test('selected validation artifacts cover exact UTF-8 reports and canonical workspace bytes', () => {
  const workspace = parcelOperationsWorkspace();
  const opts = { selections, sourceName: 'parcel-views.json' };
  const result = prepareNativeStaticValidationArtifacts(workspace, opts);
  assert.deepEqual(result.report, inspectNativeStaticWorkspace(workspace, opts));
  assert.equal(result.report.status, 'pass-selected-facets');
  assert.deepEqual(result.files.map(file => file.fileName), ['workspace.json', 'validation.json', 'manifest.json']);
  for (const file of result.files) {
    assert.equal(sha(file.content), file.sha256);
    assert.equal(Buffer.byteLength(file.content), file.bytes);
    assert.equal(file.encoding, 'utf8');
  }
  assert.deepEqual(JSON.parse(result.files[0].content), result.report.workspace);
  assert.deepEqual(JSON.parse(result.files[2].content), result.manifest);
  assert.ok(Object.isFrozen(result.files));
});

test('an exhausted validation yields only its diagnostic report', () => {
  const result = prepareNativeStaticValidationArtifacts(parcelOperationsWorkspace(), { selections, maxValidationSteps: 10 });
  assert.deepEqual(Object.keys(result), ['report']);
  assert.equal(result.report.status, 'inconclusive');
  assert.equal(result.report.work.exhausted, true);
});

test('the bundled source guide lists every selected report facet and pins normative sources', async () => {
  const root = new URL('../', import.meta.url);
  const capability = getNativeStaticValidationCapabilities();
  const guide = JSON.parse(await readFile(new URL(capability.sourceFacetTable, root), 'utf8'));
  const report = inspectNativeStaticWorkspace(parcelOperationsWorkspace());
  assert.equal(guide.nativeVersion, capability.nativeVersion);
  assert.deepEqual(guide.facets.map(facet => facet.id), report.facets);
  for (const facet of guide.facets) await access(new URL(facet.implementation, root));
  for (const item of guide.sources) {
    assert.match(item.url, /^https:\/\/www\.omg\.org\//);
    assert.match(item.sha256, /^[a-f0-9]{64}$/);
  }
});
