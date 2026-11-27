import assert from 'node:assert/strict';
import test from 'node:test';
import {
  inspectNativeUmlModel, mergePackageCharacteristics, mergePackageMultiplicityTraits,
  packageMergeOrder, parseNativePackageMergeTraitRequests,
  selectPackageMergeType, source22PackageMergeCharacteristics,
} from '@inkstick/core';
import { distributionRule, shippingRule } from '../examples/semantic/package-merge-characteristics.mjs';

const unsupported = code => error => error.diagnostics?.some(item => item.code === code);

test('matching Property characteristics combine flags, visibility and exact bounds', () => {
  const result = mergePackageCharacteristics('2.5.1', 'property', shippingRule, distributionRule);
  assert.deepEqual(result, {
    visibility: 'public', lower: '0', upper: '*', isOrdered: true, isUnique: true,
    isDerived: true, isStatic: false, isReadOnly: false, isLeaf: false,
  });
  assert.equal(shippingRule.lower, '2');
  assert.ok(Object.isFrozen(result));
});

test('multiplicities retain integers outside Number precision and refuse mismatched uniqueness', () => {
  const a = { lower: '9007199254740993', upper: '9007199254741000', isUnique: true, isOrdered: true };
  const b = { lower: '+09007199254740992', upper: '9007199254741001', isUnique: true, isOrdered: false };
  assert.deepEqual(mergePackageMultiplicityTraits(a, b), {
    lower: '9007199254740992', upper: '9007199254741001', isUnique: true, isOrdered: true,
  });
  assert.throws(() => mergePackageMultiplicityTraits(a, { ...b, isUnique: false }),
    unsupported('package-merge-unique-mismatch'));
});

test('the UML 2.2 source policy retains edition-specific Classifier fields', () => {
  const example = { visibility: 'private', isAbstract: true };
  assert.deepEqual(source22PackageMergeCharacteristics('classifier', example, { ...example, isAbstract: false }),
    { visibility: 'private', isAbstract: false });
  assert.throws(() => source22PackageMergeCharacteristics('classifier', { ...example, isLeaf: true }, example),
    unsupported('package-merge-modern-trait-unavailable'));
});

test('matching Properties require consistent static characteristics', () => {
  assert.throws(() => mergePackageCharacteristics('2.5.1', 'property', shippingRule, {
    ...distributionRule, isStatic: true,
  }), unsupported('package-merge-static-mismatch'));
});

test('the type selector exposes incomparable minima and verifies a caller choice', () => {
  const parents = new Map([['RouteA', ['Service', 'Record']], ['RouteB', ['Service', 'Record']], ['Service', ['Top']], ['Record', ['Top']]]);
  const graph = {
    kind: () => 'class-or-datatype',
    parents: id => parents.get(id) ?? [],
    spend() {},
    issue: (code, related, category) => Object.assign(new Error(code), { related, category }),
  };
  const types = ['RouteA', 'RouteB'];
  assert.throws(() => selectPackageMergeType(types, graph), error =>
    error.category === 'semantic-variation' && error.related.join(',') === 'Record,Service');
  const selected = selectPackageMergeType(types, graph, 'Service');
  assert.equal(selected.selected, 'Service');
  assert.deepEqual(selected.commonSupertypes, ['Record', 'Service', 'Top']);
  assert.throws(() => selectPackageMergeType(types, graph, 'RouteA'), /package-merge-type-choice-not-conforming/);
});

test('package dependency order is deterministic and detects native merge cycles', () => {
  const graph = {
    packages: () => ['Updated', 'Initial', 'Reviewed'], parent: () => undefined,
    merges: id => id === 'Updated' ? [{ id: 'u', target: 'Reviewed' }]
      : id === 'Reviewed' ? [{ id: 'r', target: 'Initial' }] : [],
    spend() {},
    issue: code => new Error(code),
  };
  assert.deepEqual(packageMergeOrder(graph), ['Initial', 'Reviewed', 'Updated']);
  const edge = (id, ref) => ({ id, metaclass: 'PackageMerge', properties: { mergedPackage: [{ ref }] } });
  const pkg = (id, ref) => ({ id, metaclass: 'Package', properties: { packageMerge: [{ ref }] } });
  const report = inspectNativeUmlModel({
    format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [{ uri: 'urn:example:merge-loop', elements: [pkg('A', 'AB'), pkg('B', 'BA'), edge('AB', 'B'), edge('BA', 'A')] }],
  });
  assert.equal(report.facets.find(item => item.id === 'ownership').status, 'rejected');
  assert.ok(report.diagnostics.some(item => item.code === 'package-merge-cycle'));
});

test('trait request parsing retains qualified identities and leaves accessors passive', () => {
  const request = { receiving: { resource: 'urn:example:parts', ref: 'Receiver' }, merged: { ref: 'Increment' } };
  assert.deepEqual(parseNativePackageMergeTraitRequests(JSON.stringify([request])), [request]);
  let read = false;
  const invalid = { get receiving() { read = true; return request.receiving; }, merged: request.merged };
  assert.throws(() => parseNativePackageMergeTraitRequests([invalid]), unsupported('non-passive-package-merge-data'));
  assert.equal(read, false);
});
