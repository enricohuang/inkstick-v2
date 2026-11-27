import assert from 'node:assert/strict';
import test from 'node:test';
import {
  projectNativeClassView, renderNativeClassView, rendererNames, SemanticDataError,
  parseUmlWorkspaceJson, serializeUmlWorkspaceJson, SemanticWorkspaceRepository,
} from '@inkstick/core';
import { libraryLoanClassWorkspace } from '../examples/semantic/library-loan-class.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const chosen = { showAssociations: true, showAssociationClasses: true, showOperations: true, showMemberValues: true };
const project = (workspace = libraryLoanClassWorkspace(), options = chosen) =>
  projectNativeClassView(workspace, 'loan-details', options);
const record = (workspace, id) => workspace.model.resources[0].elements.find(item => item.id === id);
const failure = (code, category) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(d => d.code === code && (category === undefined || d.category === category));

test('one native AssociationClass occurrence supplies a classifier box and binary path', () => {
  const workspace = libraryLoanClassWorkspace();
  const saved = structuredClone(workspace);
  const projection = project(workspace);
  const [compound] = projection.associationClasses;
  assert.equal(compound.occurrenceId, 'loan');
  assert.deepEqual(compound.associationClass, libraryRef('Borrowing'));
  assert.deepEqual(compound.ends.map(end => [end.end.ref, end.occurrenceId]), [
    ['bookEnd', 'book-for-review'], ['memberEnd', 'member'],
  ]);
  assert.deepEqual(compound.attachment, {
    fromRelationship: compound.relationshipPresentationId,
    toClassifier: compound.presentationId,
    direction: 'undirected',
    canonicalModelObject: false,
  });
  assert.equal(projection.associations[0].presentationId, compound.relationshipPresentationId);
  const node = projection.diagram.nodes.find(item => item.id === compound.presentationId);
  assert.deepEqual(node.attributes.map(item => item.display), ['returned [1] = false']);
  assert.deepEqual(node.operations.map(item => item.display), ['checkDueDate() {query}']);
  assert.ok(projection.diagram.edges.some(e => e.associationClass === node.id && e.label.includes('Borrowing')));
  assert.deepEqual(workspace, saved);
});

test('stereotype captions follow the active Class or Association Extension role', () => {
  const projection = project();
  const [compound] = projection.associationClasses;
  const node = projection.diagram.nodes.find(item => item.id === compound.presentationId);
  const edge = projection.diagram.edges.find(item => item.id === compound.relationshipPresentationId);
  assert.deepEqual(node.stereotypes.map(item => item.label), ['«Auditable»']);
  assert.equal(edge.label, '«Retained»\nBorrowing');
  const captions = new Map(projection.profileApplications.map(item => [item.application.ref, item.presentationId]));
  assert.equal(captions.get('loanAuditable'), node.id);
  assert.equal(captions.get('loanRetained'), edge.id);
});

test('composed AssociationClass edits round-trip qualified bindings across views', () => {
  const workspace = libraryLoanClassWorkspace();
  const repository = new SemanticWorkspaceRepository(workspace);
  const transaction = repository.beginTransaction();
  transaction.model.renameElement(libraryRef('Borrowing').resource, 'Borrowing', 'Signed loan');
  transaction.commit();
  const reread = parseUmlWorkspaceJson(serializeUmlWorkspaceJson(repository.snapshot()));
  for (const view of ['loans', 'loan-details']) {
    const projection = projectNativeClassView(reread, view, chosen);
    const [compound] = projection.associationClasses;
    const node = projection.diagram.nodes.find(item => item.id === compound.presentationId);
    const edge = projection.diagram.edges.find(item => item.id === compound.relationshipPresentationId);
    assert.equal(node.label, 'Signed loan');
    assert.match(edge.label, /Signed loan/);
  }
  assert.deepEqual(project(reread).associationClasses, project(workspace).associationClasses);
});

test('AssociationClass disjoint attributes and the forbidden self endpoint are checked', () => {
  const overlapping = structuredClone(libraryLoanClassWorkspace());
  record(overlapping, 'Borrowing').properties.ownedAttribute.push({ ref: 'memberEnd' });
  assert.throws(() => project(overlapping), failure('AssociationClass-disjoint_attributes_ends', 'invalid-model'));
  const self = structuredClone(libraryLoanClassWorkspace());
  record(self, 'bookEnd').properties.type = [{ ref: 'Borrowing' }];
  for (const view of self.views) {
    const instance = view.occurrences.find(item => item.id === 'loan');
    if (instance) instance.associationEnds.find(item => item.end.ref === 'bookEnd').occurrence = 'loan';
  }
  assert.throws(() => project(self), failure('AssociationClass-cannot_be_defined', 'invalid-model'));
});

test('the native toggle and Association work budget guard the complete compound view', () => {
  const workspace = libraryLoanClassWorkspace();
  assert.throws(() => project(workspace, { ...chosen, showAssociationClasses: false }),
    failure('native-association-kind-unsupported', 'unsupported-capability'));
  assert.throws(() => project(workspace, { ...chosen, maxAssociationSteps: 3 }),
    failure('native-association-view-budget', 'inconclusive'));
});

test('both rendering backends preserve the distinct box and association path', async () => {
  for (const renderer of rendererNames) {
    const { image, projection } = await renderNativeClassView(libraryLoanClassWorkspace(), 'loan-details', { ...chosen, renderer });
    const { presentationId, relationshipPresentationId } = projection.associationClasses[0];
    assert.ok(image.svg.includes(`data-node="${presentationId}" data-kind="association-class"`));
    assert.ok(image.svg.includes(`data-association-class="${presentationId}" data-association="${relationshipPresentationId}"`));
    assert.match(image.svg, /«Auditable»/);
    assert.match(image.svg, /«Retained»/);
  }
});
