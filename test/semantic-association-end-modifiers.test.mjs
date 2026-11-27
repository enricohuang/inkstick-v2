import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { prepareNativeClassViewArtifacts, projectNativeClassView, SemanticDataError } from '@inkstick/core';
import { libraryEndModifiersWorkspace } from '../examples/semantic/library-end-modifiers.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const options = { showAssociations: true, showAssociationQualifiers: true, showAssociationEndModifiers: true };
const project = (workspace = libraryEndModifiersWorkspace(), flags = options) =>
  projectNativeClassView(workspace, 'loan-details', flags);
const record = (workspace, id) => workspace.model.resources[0].elements.find(item => item.id === id);
const failure = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('derived union and native qualified targets extend the end display while retaining the role', () => {
  const workspace = libraryEndModifiersWorkspace();
  const unchanged = structuredClone(workspace);
  const projection = project(workspace);
  const [source] = projection.associations[0].ends;
  assert.equal(source.role, 'borrowed books');
  assert.equal(source.label.primary, '/borrowed books {union, subsets Reader::current reading, redefines Reader::current reading}');
  assert.equal(projection.diagram.edges[0].sourceRole, source.role);
  assert.deepEqual(source.modifiers.subsets, [{
    property: libraryRef('activeReading'), owner: libraryRef('Reader'), name: 'current reading', label: 'Reader::current reading',
  }]);
  assert.deepEqual(source.modifiers.redefines, source.modifiers.subsets);
  const [decision] = source.modifiers.redefinitionDecisions;
  assert.deepEqual(decision.redefining, libraryRef('bookEnd'));
  assert.deepEqual(decision.redefined, libraryRef('activeReading'));
  assert.equal(decision.consistent, true);
  assert.equal(decision.contextValid, true);
  assert.equal(source.qualifiers[0].endpointOccurrenceId, 'book-for-review');
  assert.deepEqual(workspace, unchanged);
});

test('renamed owners and targets refresh the caption without changing binding identities', () => {
  const workspace = libraryEndModifiersWorkspace();
  const before = project(workspace).associations[0].ends[0];
  record(workspace, 'Reader').properties.name = ['Library reader'];
  record(workspace, 'activeReading').properties.name = ['all active loans'];
  const after = project(workspace).associations[0].ends[0];
  assert.equal(after.modifiers.subsets[0].label, 'Library reader::all active loans');
  assert.deepEqual(after.modifiers.subsets[0].property, before.modifiers.subsets[0].property);
  assert.deepEqual(after.modifiers.redefinitionDecisions, before.modifiers.redefinitionDecisions);
  assert.deepEqual(after.qualifiers, before.qualifiers);
});

test('selected invalid redefinition is refused through the pinned Property query', () => {
  const workspace = libraryEndModifiersWorkspace();
  record(workspace, 'activeReading').properties.isLeaf = [true];
  assert.throws(() => project(workspace), failure('RedefinableElement-non_leaf_redefinition'));
});

test('legacy and work-limit mode keep their own diagnostics', () => {
  const workspace = libraryEndModifiersWorkspace();
  assert.throws(() => project(workspace, { ...options, showAssociationEndModifiers: false }), failure('native-association-end-unsupported'));
  assert.throws(() => project(workspace, { ...options, maxAssociationSteps: 10 }), failure('native-association-view-budget'));
});

test('modifiers compose with qualifiers in the same measured artifact', async () => {
  const bundle = await prepareNativeClassViewArtifacts(libraryEndModifiersWorkspace(), 'loan-details', options);
  const svg = bundle.files.find(file => file.fileName === 'view.svg').content;
  assert.match(svg, /data-qualifier-owner=/);
  assert.match(svg, /\/borrowed books/);
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const labels = Array.from(xml.getElementsByTagName('text'), item => item.textContent).join(' ');
  assert.match(labels, /redefines Reader::current reading/);
});
