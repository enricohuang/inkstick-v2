import assert from 'node:assert/strict';
import test from 'node:test';
import {
  exportNativeXmi, nativeXmiProfile, NativeProfileRepository, parseNativeAssociationViewOptions,
  parseUmlWorkspaceJson, projectNativeClassView, renderNativeClassView, SemanticDataError,
  SemanticWorkspaceRepository, serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { libraryAssociationWorkspace } from '../examples/semantic/library-association-view.mjs';
import { libraryStructuralWorkspace } from '../examples/semantic/library-structural-types.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const options = { showAssociations: true };
const project = (workspace = libraryAssociationWorkspace(), view = 'loans', configured = options) =>
  projectNativeClassView(workspace, view, configured);
const source = (workspace, id) => workspace.model.resources[0].elements.find(element => element.id === id);
const loan = (workspace, view = 'loans') => workspace.views.find(item => item.id === view)
  .occurrences.find(item => item.element.ref === 'Borrowing');
const code = expected => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === expected);

test('binary Association bindings follow native memberEnd order and keep exact Property and Type identities', () => {
  const projection = project();
  const [association] = projection.associations;
  assert.deepEqual(association.association, libraryRef('Borrowing'));
  assert.equal(association.orientation, 'memberEnd-order');
  assert.equal(association.navigationPolicy, 'all-arrows-and-crosses');
  assert.deepEqual(association.ends.map(item => [item.end, item.type, item.occurrenceId]), [
    [libraryRef('bookEnd'), libraryRef('Book'), 'book'],
    [libraryRef('memberEnd'), libraryRef('Member'), 'member'],
  ]);
  assert.deepEqual(projection.relationships, []);
  assert.deepEqual(projection.diagram.edges.map(item => [item.from, item.to]),
    [[association.ends[0].presentationId, association.ends[1].presentationId]]);
});

test('native navigation and effective multiplicity drive independent end marks', () => {
  const projection = project();
  const [sourceEnd, targetEnd] = projection.associations[0].ends;
  assert.deepEqual([sourceEnd.navigable, sourceEnd.navigationSource], [true, 'classifier']);
  assert.deepEqual([targetEnd.navigable, targetEnd.navigationSource], [false, 'none']);
  assert.deepEqual(sourceEnd.label, { primary: 'borrowed books', secondary: '0..*' });
  assert.equal(targetEnd.multiplicityLabel, '1');
  assert.deepEqual(projection.diagram.edges[0].endAdornments, {
    source: { navigation: 'navigable' },
    target: { navigation: 'non-navigable', wholePart: 'aggregation' },
  });
  assert.equal(projection.members.some(item => item.element.ref === 'bookEnd'), false);
});

test('Association-owned navigable ends get their navigation from navigableOwnedEnd', () => {
  const workspace = libraryAssociationWorkspace();
  source(workspace, 'Borrowing').properties.navigableOwnedEnd = [{ ref: 'memberEnd' }];
  source(workspace, 'bookEnd').properties.aggregation = ['composite'];
  const projection = project(workspace);
  const [, end] = projection.associations[0].ends;
  assert.equal(end.navigationSource, 'navigableOwnedEnd');
  assert.equal(end.navigable, true);
  assert.deepEqual(projection.diagram.edges[0].endAdornments.target, { navigation: 'navigable', wholePart: 'composition' });
});

test('qualified selectors choose a repeated occurrence without changing end order', () => {
  const workspace = libraryAssociationWorkspace();
  loan(workspace, 'loan-details').associationEnds.reverse();
  const [association] = project(workspace, 'loan-details').associations;
  assert.deepEqual(association.ends.map(item => [item.end.ref, item.occurrenceId]),
    [['bookEnd', 'book-for-review'], ['memberEnd', 'member']]);
  assert.equal(project(workspace).associations[0].ends[0].occurrenceId, 'book');
});

test('missing, hidden, wrong-type and ambiguous occurrence choices get located diagnostics', () => {
  const workspace = libraryAssociationWorkspace();
  const missing = structuredClone(workspace);
  loan(missing, 'loan-details').associationEnds[0].occurrence = 'missing';
  assert.throws(() => project(missing, 'loan-details'), code('association-selector-occurrence-unresolved'));
  const wrongType = structuredClone(workspace);
  loan(wrongType, 'loan-details').associationEnds[0].occurrence = 'member';
  assert.throws(() => project(wrongType, 'loan-details'), code('association-selector-type'));
  const hidden = structuredClone(workspace);
  hidden.views.at(-1).occurrences.find(item => item.id === 'book-for-review').hidden = true;
  assert.throws(() => project(hidden, 'loan-details'), code('native-association-endpoint-inconclusive'));
  delete loan(workspace, 'loan-details').associationEnds;
  assert.throws(() => project(workspace, 'loan-details'), code('native-association-endpoint-inconclusive'));
});

test('a self Association retains two Properties on one classifier occurrence', async () => {
  const workspace = libraryAssociationWorkspace();
  source(workspace, 'bookEnd').properties.type = [{ ref: 'Member' }];
  for (const view of ['loans', 'loan-details']) loan(workspace, view).associationEnds[0].occurrence = 'member';
  const { projection, image } = await renderNativeClassView(workspace, 'loans', options);
  assert.deepEqual(projection.associations[0].ends.map(item => [item.end.ref, item.occurrenceId]),
    [['bookEnd', 'member'], ['memberEnd', 'member']]);
  assert.equal(projection.diagram.edges[0].from, projection.diagram.edges[0].to);
  assert.ok(image.layout.edges[0].points.length >= 4);
});

test('native Association projection admits selected structural Type families across resources', () => {
  const workspace = libraryStructuralWorkspace();
  const resource = 'urn:example:library-shelf-registry';
  source(workspace, 'bookEnd').properties.type = [{ resource, ref: 'ShelfPosition' }];
  source(workspace, 'memberEnd').properties.type = [{ ref: 'LoanState' }];
  const occurrence = loan(workspace);
  occurrence.associationEnds = [
    { end: libraryRef('bookEnd'), occurrence: 'position' },
    { end: libraryRef('memberEnd'), occurrence: 'status' },
  ];
  workspace.views[0].occurrences = [
    { id: 'position', element: { resource, ref: 'ShelfPosition' } },
    { id: 'status', element: libraryRef('LoanState') },
    occurrence,
  ];
  const [association] = project(workspace, 'loans', { ...options, showStructuralTypes: true }).associations;
  assert.deepEqual(association.ends.map(item => item.type), [{ resource, ref: 'ShelfPosition' }, libraryRef('LoanState')]);
  assert.throws(() => project(workspace), code('native-class-metaclass-unavailable'));
});

test('atomic edits update native captions in both views while preserving bindings', () => {
  const workspace = libraryAssociationWorkspace();
  const repository = new SemanticWorkspaceRepository(workspace);
  const change = repository.beginTransaction();
  change.model.renameElement(libraryRef('').resource, 'bookEnd', 'circulating volumes');
  change.commit();
  for (const view of ['loans', 'loan-details']) {
    const before = project(workspace, view).associations[0];
    const after = project(repository.snapshot(), view).associations[0];
    assert.deepEqual(after.ends.map(item => item.occurrenceId), before.ends.map(item => item.occurrenceId));
    assert.equal(after.ends[0].label.primary, 'circulating volumes');
    assert.deepEqual(after.ends[0].end, before.ends[0].end);
  }
});

test('qualified selectors round trip with the workspace while model exchange keeps its native document', () => {
  const workspace = libraryAssociationWorkspace();
  const restored = parseUmlWorkspaceJson(serializeUmlWorkspaceJson(workspace));
  assert.deepEqual(loan(restored, 'loan-details').associationEnds, loan(workspace, 'loan-details').associationEnds);
  const exchange = exportNativeXmi(workspace.model, { profile: nativeXmiProfile });
  assert.equal(JSON.stringify(exchange).includes('book-for-review'), false);
});

test('association end stereotype captions follow the end and retain Property identity', () => {
  const workspace = libraryAssociationWorkspace();
  const repository = new NativeProfileRepository(workspace.model);
  const transaction = repository.beginTransaction();
  const uri = 'urn:example:circulation-audit';
  const profile = transaction.defineProfile({
    uri, id: 'Audit', name: 'Audit', namespace: 'urn:example:circulation-audit:v1',
    stereotypes: [{ id: 'Tracked', name: 'Tracked', extends: 'Property' }],
  });
  transaction.applyProfile({ id: 'libraryAudit', package: libraryRef('Library'), profile });
  transaction.applyStereotype({
    id: 'trackedBooks', resource: libraryRef('').resource, profile,
    stereotype: { resource: uri, ref: 'Tracked' }, base: libraryRef('bookEnd'),
  });
  transaction.commit();
  const projection = project({ ...workspace, model: repository.snapshot() });
  assert.equal(projection.associations[0].ends[0].label.primary, '«Tracked»\nborrowed books');
  assert.equal(projection.profileApplications[0].memberKey, 'ends.0');
  assert.deepEqual(projection.profileApplications[0].base, libraryRef('bookEnd'));
});

test('unsupported facts, editions and work limits produce distinct diagnostics', () => {
  const workspace = libraryAssociationWorkspace();
  assert.throws(() => project(workspace, 'loans', {}), code('native-class-metaclass-unavailable'));
  assert.throws(() => project({ ...workspace, model: { ...workspace.model, umlVersion: '2.5' } }),
    code('native-association-view-version'));
  assert.throws(() => project(workspace, 'loans', { ...options, maxAssociationSteps: 1 }), code('native-association-view-budget'));
  assert.throws(() => parseNativeAssociationViewOptions({ showAssociations: 'on' }), code('native-association-view-options'));
  source(workspace, 'bookEnd').properties.isDerived = [true];
  assert.throws(() => project(workspace), code('native-association-end-unsupported'));
});

test('both renderers preserve edge bindings across layout direction changes', async () => {
  const workspace = libraryAssociationWorkspace();
  const expected = project(workspace).associations;
  for (const [renderer, direction] of [['inkstick', 'right'], ['excalidraw', 'left']]) {
    const { projection, image } = await renderNativeClassView(workspace, 'loans', { ...options, direction, renderer });
    assert.deepEqual(projection.associations, expected);
    assert.match(image.svg, /data-source-marker="open" data-target-marker="diamond" data-target-companion-marker="non-navigable"/);
    assert.match(image.svg, /borrowed books/);
  }
});
