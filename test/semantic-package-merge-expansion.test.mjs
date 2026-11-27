import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NativeOwnershipRepository, NativePackageMergeIndex, SemanticDataError,
  parseNativePackageMergeExpansionOptions, parseNativePackageMergeExpansionQueries, parseNativePackageMergeExpansionRequests,
} from '@inkstick/core';
import { parcelExpansionModel } from '../examples/semantic/parcel-package-expansion.mjs';
import { parcelRef } from '../examples/semantic/parcel-package-merge.mjs';

const root = parcelRef('Dispatch');
const diagnostics = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);
const native = (model = parcelExpansionModel()) => new NativePackageMergeIndex(model);
const record = (resource, ref) => resource.elements.find(item => item.id === ref);

test('native expansion creates one copy with two origins and rewrites the copied Type', () => {
  const source = parcelExpansionModel();
  const before = structuredClone(source);
  const result = native(source).expand(root, { resourceUri: 'urn:example:combined-parcels' });
  const capacity = result.copies.find(item => item.source.ref === 'publicCapacity').copy;
  const other = result.copies.find(item => item.source.ref === 'internalCapacity').copy;
  const type = result.copies.find(item => item.source.ref === 'Measurement').copy;
  assert.deepEqual(capacity, other);
  assert.deepEqual(record(result.resource, capacity.ref).properties.type, [{ ref: type.ref }]);
  assert.equal(result.typeResolutions[0].selection, 'same-type');
  assert.equal(result.typeResolutions[0].selectedType.ref, type.ref);
  assert.deepEqual(result.document.resources[0], source.resources[0]);
  assert.deepEqual(source, before);
  assert.ok(Object.isFrozen(result.copies));
});

test('expansion synthesizes the combined literal bounds in the receiving context', () => {
  const result = native().expand(root);
  const view = result.resource;
  const bounds = new Map(result.synthesized.map(item => [item.property, record(view, item.copy.ref)]));
  assert.deepEqual(bounds.get('lowerValue').properties.value, [{ integer: '1' }]);
  assert.deepEqual(bounds.get('upperValue').properties.value, [{ unlimited: '*' }]);
  assert.equal(result.matchedTypeConformanceChecked, true);
  assert.equal(result.fullPackageMergeSemantics, false);
});

test('normalization consumes the directive and retains existing receiving identities', () => {
  const source = parcelExpansionModel();
  const result = native(source).normalize(root);
  assert.deepEqual(result.root, root);
  assert.deepEqual(result.removedDirectives, [parcelRef('mergeRouting')]);
  assert.equal(record(result.resource, 'mergeRouting'), undefined);
  assert.equal(record(result.resource, 'publicCapacity').properties.isDerived[0], true);
  assert.ok(record(result.resource, 'LocalRoute'));
  assert.deepEqual(result.sourceDocument, source);
  assert.deepEqual(result.sourceDocument.resources[0].elements.find(item => item.id === 'mergeRouting'),
    source.resources[0].elements.find(item => item.id === 'mergeRouting'));
  assert.doesNotThrow(() => new NativeOwnershipRepository(result.document));
});

test('result identity is deterministic under repeated expansion of the same snapshot', () => {
  const index = native();
  assert.deepEqual(index.expand(root), index.expand(root));
  assert.deepEqual(index.normalize(root), index.normalize(root));
});

test('a requested result namespace cannot overwrite a loaded resource', () => {
  assert.throws(() => native().expand(root, { resourceUri: root.resource }), diagnostics('package-merge-result-uri-occupied'));
});

test('a bounded expansion fails without mutating the source', () => {
  const model = parcelExpansionModel();
  const before = structuredClone(model);
  const index = new NativePackageMergeIndex(model, { maxSteps: 45 });
  assert.throws(() => index.expand(root), diagnostics('package-merge-expansion-budget-exhausted'));
  assert.deepEqual(model, before);
});

test('expansion parsers preserve strict references and accept explicit normalized query envelopes', () => {
  const picks = [{ element: parcelRef('publicCapacity'), type: parcelRef('Measurement') }];
  const request = { receiving: root, mode: 'normalize', typeChoices: picks };
  assert.deepEqual(parseNativePackageMergeExpansionRequests([root]), [root]);
  assert.deepEqual(parseNativePackageMergeExpansionQueries([root, request]), [root, request]);
  assert.deepEqual(parseNativePackageMergeExpansionOptions({ typeChoices: picks }), { typeChoices: picks });
  assert.throws(() => parseNativePackageMergeExpansionRequests([request]), diagnostics('invalid-package-merge-expansion-requests'));
});
