import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativeReferenceRelations, SemanticDataError } from '@inkstick/core';

const resource = 'urn:example:references';
const ref = id => ({ ref: id, resource });
const node = (id, metaclass, properties = {}) => ({ id, metaclass, properties });
const model = elements => ({
  format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [{ uri: resource, elements }],
});
const reports = code => error => error instanceof SemanticDataError && error.diagnostics.some(entry => entry.code === code);
const indexed = (elements, options) => new NativeReferenceRelations(model(elements), options);

test('native opposites and subsets supply owner and membership without materializing fields', () => {
  const view = indexed([
    node('Root', 'Model', { packagedElement: [{ ref: 'Book' }] }),
    node('Book', 'Class', { ownedAttribute: [{ ref: 'title' }] }), node('title', 'Property'),
  ]);
  assert.deepEqual(view.referenceSet(ref('title'), 'class'), [ref('Book')]);
  assert.deepEqual(view.referenceSet(ref('title'), 'owner'), [ref('Book')]);
  assert.deepEqual(view.referenceSet(ref('Book'), 'ownedMember'), [ref('title')]);
  assert.equal(Object.hasOwn(view.document.resources[0].elements[2].properties, 'class'), false);
});

test('directed endpoints derive from native client/supplier and specific/general', () => {
  const view = indexed([
    node('Entry', 'Class'),
    node('Article', 'Class', { generalization: [{ ref: 'inheritance' }] }),
    node('inheritance', 'Generalization', { general: [{ ref: 'Entry' }] }),
    node('uses', 'Dependency', { client: [{ ref: 'Entry' }], supplier: [{ ref: 'Article' }] }),
  ]);
  assert.deepEqual(view.directedEndpoints(ref('inheritance')), { sources: [ref('Article')], targets: [ref('Entry')] });
  assert.deepEqual(view.directedEndpoints(ref('uses')), { sources: [ref('Entry')], targets: [ref('Article')] });
});

test('binary opposite derivation waits for complete association end membership', () => {
  const association = count => [
    node('Book', 'Class'),
    node('binding', 'Association', {
      ownedEnd: Array.from({ length: count }, (_, index) => ({ ref: `end${index}` })),
    }),
    ...Array.from({ length: count }, (_, index) => node(`end${index}`, 'Property', { type: [{ ref: 'Book' }] })),
  ];
  assert.deepEqual(indexed(association(2)).referenceSet(ref('end0'), 'opposite'), [ref('end1')]);
  assert.deepEqual(indexed(association(3)).referenceSet(ref('end0'), 'opposite'), []);
});

test('association end lookup uses the exact native inverse source ID', () => {
  const view = indexed([
    node('Client', 'Class'), node('Target', 'Class'),
    node('uses', 'Dependency', { client: [{ ref: 'Client' }], supplier: [{ ref: 'Target' }] }),
  ]);
  assert.deepEqual(view.associationEndSet(ref('Target'), 'A_supplier_supplierDependency-supplierDependency'), [ref('uses')]);
});

test('incomplete required relationships and inconsistent asserted derived sets reject', () => {
  assert.throws(() => indexed([node('broken', 'Generalization')]), reports('native-reference-cardinality'));
  assert.throws(() => indexed([
    node('Book', 'Class', { ownedAttribute: [{ ref: 'title' }], ownedMember: [] }),
    node('title', 'Property'),
  ]), reports('native-reference-inconsistency'));
});

test('a reference fact budget cannot return a partial index', () => {
  const elements = [
    node('Book', 'Class', { ownedAttribute: [{ ref: 'title' }] }), node('title', 'Property'),
  ];
  assert.throws(() => indexed(elements, { maxFacts: 1 }), error =>
    error instanceof SemanticDataError && error.diagnostics.some(entry =>
      entry.code === 'reference-fact-budget-exhausted' && entry.category === 'inconclusive'));
});
