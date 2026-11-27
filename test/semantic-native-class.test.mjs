import assert from 'node:assert/strict';
import test from 'node:test';
import { projectNativeClassView, renderNativeClassView, SemanticDataError } from '@inkstick/core';
import { libraryClassWorkspace } from '../examples/semantic/library-class-view.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const source = libraryClassWorkspace;
const project = (workspace = source(), options) => projectNativeClassView(workspace, 'catalogue', options);
const occurrence = (workspace, id) => workspace.views.find(view => view.id === 'catalogue').occurrences.find(item => item.id === id);
const native = (workspace, id) => workspace.model.resources[0].elements.find(element => element.id === id);
const nodeId = (result, occurrenceId) => result.nodes.find(binding => binding.occurrenceId === occurrenceId).presentationId;
const diagramNode = (result, occurrenceId) => result.diagram.nodes.find(node => node.id === nodeId(result, occurrenceId));
const issue = code => error => error instanceof SemanticDataError &&
  error.diagnostics.some(diagnostic => diagnostic.code === code);

test('projection keeps diagram and native identities ordered and immutable', () => {
  const document = source();
  const original = JSON.stringify(document);
  const projected = project(document);
  assert.deepEqual(projected.nodes.map(({ occurrenceId }) => occurrenceId), ['library', 'book', 'rare book', 'member']);
  assert.deepEqual(projected.nodes[1].element, libraryRef('Book'));
  assert(Object.isFrozen(projected.members));
  assert.equal(JSON.stringify(document), original);
});

test('native property rows retain their stored order, full bounds and source properties', () => {
  const result = project();
  const book = diagramNode(result, 'book');
  assert.deepEqual(book.attributes.map(({ name }) => name), ['holders', 'librarian']);
  assert.deepEqual(book.attributes[0], {
    name: 'holders', display: '− holders: Member [0..*] {readOnly, ordered, nonunique}',
    displayKind: 'field', literalPrefix: true, static: true,
  });
  assert.deepEqual(result.members.map(({ memberKey, element }) => [memberKey, element.ref]), [
    ['attributes.0', 'holders'], ['attributes.1', 'librarian'],
  ]);
});

test('visual containment and model ownership stay independent during projection', () => {
  const workspace = source();
  occurrence(workspace, 'book').parent = 'rare book';
  const result = project(workspace);
  assert.equal(diagramNode(result, 'book').parent, nodeId(result, 'rare book'));
  assert(native(result.workspace, 'Library').properties.packagedElement.some(({ ref }) => ref === 'Book'));
});

test('graph layout direction cannot reverse directed native relationships', () => {
  for (const direction of ['right', 'left']) {
    const result = project(undefined, { direction });
    const generalization = result.diagram.edges.find(({ kind }) => kind === 'generalization');
    const dependency = result.diagram.edges.find(({ kind }) => kind === 'dependency');
    assert.equal(generalization.from, nodeId(result, 'rare book'));
    assert.equal(generalization.to, nodeId(result, 'book'));
    assert.equal(dependency.from, nodeId(result, 'member'));
    assert.equal(dependency.to, nodeId(result, 'rare book'));
  }
});

test('native endpoints require one visible occurrence for each bound classifier', () => {
  const hidden = source();
  occurrence(hidden, 'book').hidden = true;
  assert.throws(() => project(hidden), issue('native-endpoint-occurrence-unavailable'));
  const duplicate = source();
  duplicate.views.at(-1).occurrences.push({ id: 'second book', element: libraryRef('Book') });
  assert.throws(() => project(duplicate), issue('native-endpoint-occurrence-unavailable'));
});

test('space and Unicode in occurrences have unique schema-safe presentation identities', () => {
  const workspace = source();
  occurrence(workspace, 'member').id = 'Member / \u{1D11E}';
  const result = project(workspace);
  const ids = result.nodes.map(({ presentationId }) => presentationId);
  assert.equal(new Set(ids).size, ids.length);
  assert(ids.every(id => /^occ_[0-9a-f]+$/.test(id)));
  assert.equal(result.relationships.find(({ element }) => element.ref === 'requests').sourceOccurrenceId, 'Member / \u{1D11E}');
});

test('active Classes and other workspace view kinds yield located refusal', () => {
  const active = source();
  native(active, 'Book').properties.isActive = [true];
  assert.throws(() => project(active), issue('native-active-class-notation-unavailable'));
  const timing = source();
  timing.views.at(-1).kind = 'timing';
  assert.throws(() => project(timing), issue('native-view-kind-unavailable'));
});

test('attributes can be hidden while the native model and directed edges remain intact', () => {
  const document = source();
  const result = project(document, { showAttributes: false });
  assert.equal(result.members.length, 0);
  assert.equal(result.diagram.edges.length, 2);
  assert.deepEqual(result.workspace.model, document.model);
});

test('explicitly empty views retain their own portable presentation', () => {
  const document = source();
  document.views.at(-1).occurrences = [];
  const projected = project(document);
  assert.equal(projected.diagram.emptyView, true);
  assert.deepEqual(projected.diagram.nodes, []);
});

test('both renderers draw the same bound rows with literal visibility and static styling', async () => {
  const document = source();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeClassView(document, 'catalogue', { renderer });
    assert.equal(image.renderer, renderer);
    assert.equal(projection.viewId, 'catalogue');
    assert.match(image.svg, /− holders/);
    assert.match(image.svg, /text-decoration="underline"/);
    assert(image.width > 0 && image.height > 0);
  }
});
