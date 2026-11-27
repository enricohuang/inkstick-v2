import assert from 'node:assert/strict';
import test from 'node:test';
import {
  projectNativeClassView, renderNativeClassView, rendererNames,
  SemanticDataError, SemanticWorkspaceRepository,
} from '@inkstick/core';
import { libraryQualifiedLoansWorkspace } from '../examples/semantic/library-qualified-loans.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const options = { showAssociations: true, showAssociationQualifiers: true };
const project = (workspace = libraryQualifiedLoansWorkspace(), flags = options) =>
  projectNativeClassView(workspace, 'loan-details', flags);
const element = (workspace, id) => workspace.model.resources[0].elements.find(item => item.id === id);
const fails = (code, category) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && (category === undefined || item.category === category));

test('the owning ends supply ordered typed or untyped native qualifier rows', () => {
  const workspace = libraryQualifiedLoansWorkspace();
  const before = structuredClone(workspace);
  const projection = project(workspace);
  const [source, target] = projection.associations[0].ends;
  assert.equal(source.occurrenceId, 'book-for-review');
  assert.deepEqual(source.qualifiers.map(q => q.qualifier), [libraryRef('edition'), libraryRef('branch')]);
  assert.deepEqual(source.qualifiers[0].type, libraryRef('Book'));
  assert.equal(source.qualifiers[1].type, undefined);
  assert.equal(source.qualifiers[1].notation.multiplicity, '0..1');
  assert.equal(target.qualifiers[0].endpointOccurrenceId, 'member');
  assert.equal(projection.diagram.edges[0].sourceQualifierLabel, 'edition: Book [1]\nbranch [0..1]');
  assert.equal(projection.diagram.edges[0].targetQualifierLabel, 'card: Member [1]');
  assert.deepEqual(workspace, before);
});

test('renaming and reordering qualifier rows preserve identities and end selectors', () => {
  const workspace = libraryQualifiedLoansWorkspace();
  const [source] = project(workspace).associations[0].ends;
  element(workspace, 'bookEnd').properties.qualifier.reverse();
  element(workspace, 'edition').properties.name = ['catalogue edition'];
  const [changed] = project(workspace).associations[0].ends;
  assert.deepEqual(changed.qualifiers.map(q => q.presentationId), source.qualifiers.map(q => q.presentationId).reverse());
  assert.deepEqual(changed.qualifiers.map(q => q.memberKey), ['ends.0.qualifiers.0', 'ends.0.qualifiers.1']);
  assert.equal(changed.qualifiers[1].name, 'catalogue edition');
  assert.deepEqual(changed.end, source.end);
  assert.equal(changed.occurrenceId, source.occurrenceId);
});

test('initial qualifier expressions stay passive and refuse at the native Property', () => {
  const workspace = libraryQualifiedLoansWorkspace();
  element(workspace, 'branch').properties.defaultValue = [{ ref: 'script' }];
  workspace.model.resources[0].elements.push({
    id: 'script', metaclass: 'OpaqueExpression', properties: { body: ['throw "no evaluation"'] },
  });
  assert.throws(() => project(workspace), error => fails('native-qualifier-notation-unsupported', 'unsupported-capability')(error) &&
    error.diagnostics[0].elementId === 'branch' && error.diagnostics[0].path.endsWith('/properties/defaultValue'));
});

test('native projection refuses omitted qualification mode and insufficient shared work', () => {
  const workspace = libraryQualifiedLoansWorkspace();
  assert.throws(() => project(workspace, { showAssociations: true }), fails('native-association-end-unsupported', 'unsupported-capability'));
  assert.throws(() => project(workspace, { ...options, maxAssociationSteps: 6 }), fails('native-association-view-budget', 'inconclusive'));
});

test('native qualifiers remain on the path of an AssociationClass', async () => {
  const workspace = libraryQualifiedLoansWorkspace();
  element(workspace, 'Borrowing').metaclass = 'AssociationClass';
  for (const renderer of rendererNames) {
    const { image, projection } = await renderNativeClassView(workspace, 'loan-details', {
      ...options, showAssociationClasses: true, renderer,
    });
    const [compound] = projection.associationClasses;
    assert.equal(compound.ends[0].qualifiers[0].relationshipPresentationId, compound.relationshipPresentationId);
    assert.deepEqual(image.layout.qualifiers.map(q => q.owner), compound.ends.map(end => end.presentationId).reverse());
    assert.equal(image.layout.associationClassLinks[0].classifier, compound.presentationId);
    assert.match(image.svg, /edition: Book \[1\]/);
  }
});

test('ownership errors roll back a workspace edit with qualified view bindings', () => {
  const repository = new SemanticWorkspaceRepository(libraryQualifiedLoansWorkspace());
  const saved = repository.snapshot();
  const native = repository.beginTransaction();
  const uri = libraryRef('Borrowing').resource;
  native.model.setRecordProperty(uri, 'bookEnd', 'qualifier', [{ ref: 'missing' }]);
  assert.throws(() => native.commit(), SemanticDataError);
  assert.deepEqual(repository.snapshot(), saved);
  assert.equal(project(repository.snapshot()).associations[0].ends[0].qualifiers.length, 2);
});
