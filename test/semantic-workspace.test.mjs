import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseUmlWorkspaceJson, SemanticDataError, SemanticWorkspaceBindings, SemanticWorkspaceRepository,
  serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { libraryRef, libraryWorkspace } from '../examples/semantic/library-workspace.mjs';

const edit = () => structuredClone(libraryWorkspace());
const uri = libraryRef('Library').resource;
const issue = (code, match = () => true) => error =>
  error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code && match(item));
const refs = (...ids) => ids.map(ref => ({ ref }));

test('workspace transport round-trips both views, selectors and occurrence order', () => {
  const input = libraryWorkspace();
  const restored = parseUmlWorkspaceJson(serializeUmlWorkspaceJson(input));
  assert.deepEqual(restored, input);
  assert.deepEqual(restored.views[0].occurrences.map(({ id }) => id), ['member', 'book', 'loan']);
  assert.deepEqual(restored.views[0].occurrences[2].associationEnds.map(({ end }) => end.ref), ['bookEnd', 'memberEnd']);
  assert(Object.isFrozen(restored.views[0].occurrences));
});

test('workspace admission retains physical JSON errors and embedded model paths', () => {
  assert.throws(() => parseUmlWorkspaceJson('{\n  "views": !\n}', { sourceName: 'library.json' }),
    issue('json-syntax', ({ source }) => source?.name === 'library.json' && source.line === 2));
  const invalid = edit();
  invalid.model.resources[0].elements[1].properties.name = false;
  assert.throws(() => parseUmlWorkspaceJson(invalid),
    issue('resource-json-shape', ({ path }) => path === '/model/resources/0/elements/1/properties/name'));
  const coordinates = edit();
  coordinates.views[1].occurrences[1].x = 40;
  assert.throws(() => parseUmlWorkspaceJson(coordinates), issue('workspace-json-shape'));
});

test('view IDs are global, while occurrence IDs are unique only within their view', () => {
  const input = edit();
  assert.doesNotThrow(() => parseUmlWorkspaceJson(input));
  input.views[0].occurrences.push(input.views[0].occurrences[1]);
  assert.throws(() => parseUmlWorkspaceJson(input), issue('duplicate-occurrence-id'));
  const duplicateView = edit();
  duplicateView.views[1].id = 'loans';
  assert.throws(() => parseUmlWorkspaceJson(duplicateView), issue('duplicate-view-id'));
});

test('versioned interaction metadata retains explicit presentation order and exact domain samples', () => {
  const input = edit();
  const order = [libraryRef('Member'), libraryRef('Book')];
  input.views.push({
    id: 'presentation', kind: 'timing', occurrences: [],
    interactionView: { version: 1, lifelineOrder: order, linearizations: [{ scope: libraryRef('Library'), fragments: order }] },
    timingView: {
      version: 1, unit: 'ms', window: { from: '-2', to: '3' }, lifelineOrder: order,
      samples: [{ id: 'a', element: libraryRef('Book'), at: '0.000000000001', boundary: 'start' }],
    },
  });
  const view = parseUmlWorkspaceJson(input).views.at(-1);
  assert.deepEqual(view.interactionView.lifelineOrder, order);
  assert.equal(view.timingView.samples[0].at, '0.000000000001');
  input.views.at(-1).kind = 'class';
  assert.throws(() => parseUmlWorkspaceJson(input), issue('workspace-json-shape'));
});

test('two occurrences can share one native element and retain independent visibility', () => {
  const repository = new SemanticWorkspaceRepository(libraryWorkspace());
  repository.beginTransaction().setOccurrenceHidden('inventory', 'library', true).commit();
  const bindings = repository.bindings();
  const hiddenBook = bindings.projectBindings('inventory').find(({ id }) => id === 'book');
  const visibleBook = bindings.projectBindings('loans').find(({ id }) => id === 'book');
  assert.deepEqual(hiddenBook.element, visibleBook.element);
  assert.equal(hiddenBook.effectiveHidden, true);
  assert.equal(visibleBook.effectiveHidden, false);
  assert.deepEqual(bindings.ownership().ownerOf(libraryRef('Book')), libraryRef('Library'));
});

test('visual parents stay within their own view, and their chains cannot cycle', () => {
  const missing = edit();
  missing.views[1].occurrences[1].parent = 'member';
  assert.throws(() => new SemanticWorkspaceBindings(missing), issue('view-parent-unresolved'));
  const cycle = edit();
  cycle.views[1].occurrences[0].parent = 'book';
  assert.throws(() => new SemanticWorkspaceBindings(cycle), issue('view-parent-cycle'));
});

test('binary selectors must bind the actual memberEnd type in the same view', () => {
  const wrong = edit();
  wrong.views[0].occurrences[2].associationEnds[0].occurrence = 'member';
  assert.throws(() => new SemanticWorkspaceBindings(wrong), issue('association-selector-type'));
  const duplicate = edit();
  duplicate.views[0].occurrences[2].associationEnds[1] = duplicate.views[0].occurrences[2].associationEnds[0];
  assert.throws(() => new SemanticWorkspaceBindings(duplicate), issue('association-selector-duplicate-end'));
});

test('n-ary selectors cover every native end with distinct explicit bindings', () => {
  const document = edit();
  const elements = document.model.resources[0].elements;
  elements[0].properties.packagedElement.push({ ref: 'Desk' });
  const loan = elements.find(({ id }) => id === 'Borrowing');
  loan.properties.memberEnd.push({ ref: 'deskEnd' });
  loan.properties.ownedEnd.push({ ref: 'deskEnd' });
  elements.push(
    { id: 'Desk', metaclass: 'Class', properties: { name: ['Desk'] } },
    { id: 'deskEnd', metaclass: 'Property', properties: { type: refs('Desk') } },
  );
  const selection = document.views[0].occurrences[2];
  selection.associationEndBindings = [...selection.associationEnds, { end: libraryRef('deskEnd'), occurrence: 'desk' }];
  document.views[0].occurrences.push({ id: 'desk', element: libraryRef('Desk') });
  assert.throws(() => parseUmlWorkspaceJson(document), issue('workspace-json-shape'));
  delete selection.associationEnds;
  assert.doesNotThrow(() => new SemanticWorkspaceBindings(document));
  selection.associationEndBindings[2] = selection.associationEndBindings[0];
  assert.throws(() => new SemanticWorkspaceBindings(document), issue('association-selector-coverage'));
});

test('native renames publish to all bound occurrences at one workspace revision', () => {
  const repository = new SemanticWorkspaceRepository(libraryWorkspace());
  const before = repository.snapshot();
  const transaction = repository.beginTransaction();
  transaction.model.renameElement(uri, 'Book', 'Volume');
  assert.equal(repository.snapshot(), before);
  const saved = transaction.commit();
  assert.equal(repository.revision, 1);
  assert.deepEqual(saved.views, before.views);
  for (const id of ['loans', 'inventory']) {
    assert.equal(repository.bindings().projectBindings(id).find(({ id }) => id === 'book').nativeName, 'Volume');
  }
});

test('losing a model target rejects staged workspace publication atomically', () => {
  const document = edit();
  document.model.resources[0].elements[0].properties.packagedElement.push({ ref: 'Shelf' });
  document.model.resources[0].elements.push({ id: 'Shelf', metaclass: 'Class', properties: {} });
  document.views[1].occurrences.push({ id: 'shelf', element: libraryRef('Shelf') });
  const repository = new SemanticWorkspaceRepository(document);
  const before = repository.snapshot();
  const invalid = repository.beginTransaction();
  invalid.model.deleteElement(libraryRef('Shelf'));
  assert.throws(() => invalid.commit(), issue('element-unresolved'));
  assert.equal(repository.snapshot(), before);
  assert.equal(repository.revision, 0);
  const repair = repository.beginTransaction();
  repair.model.deleteElement(libraryRef('Shelf'));
  repair.removeOccurrence('inventory', 'shelf');
  const saved = repair.commit();
  assert.equal(repository.revision, 1);
  assert(!saved.model.resources[0].elements.some(({ id }) => id === 'Shelf'));
  assert(!saved.views[1].occurrences.some(({ id }) => id === 'shelf'));
});

test('changing visual parent and removing a view leave native ownership untouched', () => {
  const repository = new SemanticWorkspaceRepository(libraryWorkspace());
  const model = repository.snapshot().model;
  repository.beginTransaction().setOccurrenceParent('inventory', 'book', undefined).removeView('loans').commit();
  assert.deepEqual(repository.snapshot().model, model);
  assert.deepEqual(repository.bindings().ownership().ownerOf(libraryRef('Book')), libraryRef('Library'));
  assert.deepEqual(repository.snapshot().views.map(({ id }) => id), ['inventory']);
});

test('aborted and stale model-plus-view transactions never overwrite the current revision', () => {
  const repository = new SemanticWorkspaceRepository(libraryWorkspace());
  const aborted = repository.beginTransaction().removeView('loans');
  aborted.model.renameElement(uri, 'Book', 'Discarded');
  aborted.abort();
  assert.equal(aborted.state, 'aborted');
  assert.throws(() => aborted.commit(), issue('transaction-closed'));
  const stale = repository.beginTransaction().removeView('inventory');
  repository.beginTransaction().setOccurrenceHidden('inventory', 'book', true).commit();
  const current = repository.snapshot();
  assert.throws(() => stale.commit(), issue('stale-transaction'));
  assert.equal(repository.snapshot(), current);
  assert.equal(repository.revision, 1);
});

test('one trusted work consumer is reused across native admission and projected bindings', () => {
  let calls = 0;
  const bindings = new SemanticWorkspaceBindings(libraryWorkspace(), { consumeWork: () => { calls++; } });
  const admission = calls;
  assert(admission > 5);
  bindings.projectBindings('inventory');
  assert(calls > admission);
  assert.throws(() => new SemanticWorkspaceBindings(libraryWorkspace(), { consumeWork: "counter" }), SemanticDataError);
});
