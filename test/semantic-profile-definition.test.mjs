import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createNativeUmlProfile, nativeProfileLibraries, nativeProfileTargets, nativeExpandedProfileLibraries,
  nativeExpandedProfileTargets, NativeReferenceRelations, SemanticDataError,
} from '@inkstick/core';

const libraries = nativeProfileLibraries();
const declaration = () => ({
  uri: 'urn:example:review-profile', id: 'Review', name: 'Review', namespace: 'urn:example:reviews',
  stereotypes: [
    { id: 'Reviewed', name: 'Reviewed', extends: 'Class', tags: [{ id: 'revision', name: 'revision', type: libraries.primitives.types.Integer, default: { integer: '9007199254740993' } }] },
    { id: 'Checked', name: 'Checked', extends: 'Property', tags: [{ id: 'outcome', name: 'outcome', type: { ref: 'Outcome' }, default: { ref: 'Pending' } }] },
  ],
  enumerations: [{ id: 'Outcome', name: 'Outcome', literals: [{ id: 'Pending', name: 'pending' }] }],
});
const relations = resource => new NativeReferenceRelations({ format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [resource, ...libraries.resources] });
const byId = (resource, ref) => ({ resource: resource.uri, ref });

test('the exact legacy and expanded metaclass sets share normative identities', () => {
  const expanded = nativeExpandedProfileLibraries();
  assert.deepEqual(Object.keys(libraries.metaclasses), nativeProfileTargets);
  assert.deepEqual(Object.keys(expanded.metaclasses), nativeExpandedProfileTargets);
  assert.equal(expanded.source.url, 'https://www.omg.org/spec/UML/20161101/UML.xmi');
  assert.equal(expanded.primitives.source.url, 'https://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi');
  assert.deepEqual(expanded.primitives, libraries.primitives);
  for (const name of nativeProfileTargets) assert.deepEqual(expanded.metaclasses[name], libraries.metaclasses[name]);
  assert.equal(Object.isFrozen(expanded.metamodel.elements), true);
});

test('the builder authors exact Extension roles with valid opposite types', () => {
  const resource = createNativeUmlProfile(declaration());
  const index = relations(resource);
  for (const [id, target] of [['Reviewed', 'Class'], ['Checked', 'Property']]) {
    const [base] = index.referenceSet(byId(resource, id), 'ownedAttribute');
    assert.deepEqual(index.referenceSet(base, 'type'), [libraries.metaclasses[target]]);
    const [extension] = index.referenceSet(base, 'association');
    const [end] = index.referenceSet(extension, 'ownedEnd');
    assert.deepEqual(index.referenceSet(end, 'type'), [byId(resource, id)]);
    assert.equal(index.referenceSet(extension, 'memberEnd').length, 2);
  }
});

test('the metamodel reference is also included in the explicit Profile import set', () => {
  const resource = createNativeUmlProfile(declaration());
  const index = relations(resource);
  const profile = byId(resource, 'Review');
  const [metamodelImport] = index.referenceSet(profile, 'metamodelReference');
  const imports = index.referenceSet(profile, 'packageImport');
  assert.equal(imports.length, 2);
  assert.ok(imports.some(id => id.ref === metamodelImport.ref));
  assert.deepEqual(index.referenceSet(metamodelImport, 'importedPackage'), [byId(libraries.metamodel, '_0')]);
});

test('primitive and enumeration defaults have native element identities and values', () => {
  const resource = createNativeUmlProfile(declaration());
  const index = relations(resource);
  const [number] = index.referenceSet(byId(resource, 'revision'), 'defaultValue');
  const literal = resource.elements.find(element => element.id === number.ref);
  assert.equal(literal.metaclass, 'LiteralInteger');
  assert.deepEqual(literal.properties.value, [{ integer: '9007199254740993' }]);
  const [enumerationDefault] = index.referenceSet(byId(resource, 'outcome'), 'defaultValue');
  assert.deepEqual(index.referenceSet(enumerationDefault, 'instance'), [byId(resource, 'Pending')]);
});

test('reference defaults report the distinction from literal defaults', () => {
  const input = declaration();
  input.stereotypes[0].tags[0].type = libraries.metaclasses.Class;
  input.stereotypes[0].tags[0].default = libraries.metaclasses.Class;
  assert.throws(() => createNativeUmlProfile(input), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'unsupported-profile-default');
});

test('invalid target choices and duplicate identities retain native diagnostic shapes', () => {
  const input = declaration();
  input.stereotypes[0].extends = 'Actor';
  assert.throws(() => createNativeUmlProfile(input), error => error instanceof SemanticDataError &&
    error.diagnostics[0].path === '/stereotypes/0/extends');
  const duplicate = declaration();
  duplicate.stereotypes[1].id = duplicate.stereotypes[0].id;
  assert.throws(() => createNativeUmlProfile(duplicate), error => error instanceof SemanticDataError &&
    error.diagnostics.some(issue => issue.elementId === 'Reviewed'));
});
