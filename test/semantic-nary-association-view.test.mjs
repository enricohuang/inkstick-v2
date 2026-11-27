import assert from 'node:assert/strict';
import test from 'node:test';
import {
  exportNativeXmi, getNativeClassViewCapabilities, nativeXmiProfile, projectNativeClassView,
  renderNativeClassView, SemanticDataError, SemanticWorkspaceRepository,
} from '@inkstick/core';
import { libraryHandoffWorkspace } from '../examples/semantic/library-handoff-view.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const options = { showAssociations: true, showNaryAssociations: true };
const projection = (workspace = libraryHandoffWorkspace(), view = 'handoff', opts = options) =>
  projectNativeClassView(workspace, view, opts);
const source = (workspace, id) => workspace.model.resources[0].elements.find(element => element.id === id);
const viewOccurrence = (workspace, view = 'staff-review') => workspace.views.find(item => item.id === view)
  .occurrences.find(item => item.element.ref === 'Handoff');
const code = expected => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === expected);

test('a ternary Association produces one hub and one leg for each native member Property', () => {
  const result = projection();
  const [binding] = result.naryAssociations;
  assert.equal(binding.topology, 'nary-hub');
  assert.deepEqual(binding.hub.nativeIdentity, libraryRef('Handoff'));
  assert.equal(binding.hub.canonicalModelObject, false);
  assert.deepEqual(binding.ends.map(item => item.end.ref), ['handoffMember', 'handoffBook', 'handoffStaff']);
  assert.deepEqual(binding.ends.map(item => item.role), ['recipient', 'volume', 'processed by']);
  assert.deepEqual(result.associations, []);
  assert.equal(result.diagram.nodes.filter(node => node.kind === 'association').length, 1);
  assert.equal(result.diagram.edges.length, 3);
  assert.ok(result.diagram.edges.every(edge => edge.from === binding.presentationId));
  assert.equal(getNativeClassViewCapabilities().naryAssociations.selector, 'associationEndBindings');
});

test('explicit n-ary selectors bind repeated Types independently of selector order', () => {
  const workspace = libraryHandoffWorkspace();
  const implicit = projection(workspace).naryAssociations[0];
  const explicit = projection(workspace, 'staff-review').naryAssociations[0];
  assert.equal(implicit.ends[1].occurrenceId, 'Book');
  assert.deepEqual(explicit.ends.map(item => [item.end.ref, item.occurrenceId]), [
    ['handoffMember', 'Member'], ['handoffBook', 'review-copy'], ['handoffStaff', 'Librarian'],
  ]);
  assert.deepEqual(explicit.ends.map(item => item.type), implicit.ends.map(item => item.type));
});

test('multiple native ends of the same Type can meet different occurrences', () => {
  const workspace = libraryHandoffWorkspace();
  source(workspace, 'handoffStaff').properties.type = [{ ref: 'Book' }];
  viewOccurrence(workspace).associationEndBindings[0].occurrence = 'Book';
  const [binding] = projection(workspace, 'staff-review').naryAssociations;
  assert.deepEqual(binding.ends.slice(1).map(item => [item.type.ref, item.occurrenceId]),
    [['Book', 'review-copy'], ['Book', 'Book']]);
});

test('invalid selector arity, duplicates, mismatched Types and ambiguity are diagnosed', () => {
  const workspace = libraryHandoffWorkspace();
  const missing = structuredClone(workspace);
  viewOccurrence(missing).associationEndBindings.pop();
  assert.throws(() => projection(missing, 'staff-review'), code('workspace-json-shape'));
  const duplicated = structuredClone(workspace);
  viewOccurrence(duplicated).associationEndBindings[0] = viewOccurrence(duplicated).associationEndBindings[1];
  assert.throws(() => projection(duplicated, 'staff-review'), code('association-selector-duplicate-end'));
  const wrongType = structuredClone(workspace);
  viewOccurrence(wrongType).associationEndBindings[0].occurrence = 'Book';
  assert.throws(() => projection(wrongType, 'staff-review'), code('association-selector-type'));
  delete viewOccurrence(workspace).associationEndBindings;
  assert.throws(() => projection(workspace, 'staff-review'), code('native-association-endpoint-inconclusive'));
});

test('adding and reordering a fourth end updates both views with stable old leg IDs', () => {
  const workspace = libraryHandoffWorkspace();
  const repository = new SemanticWorkspaceRepository(workspace);
  const before = projection(workspace).naryAssociations[0];
  const beforeReview = projection(workspace, 'staff-review').naryAssociations[0];
  const transaction = repository.beginTransaction();
  const uri = libraryRef('Handoff').resource;
  transaction.model.createElementRecord(uri, {
    id: 'handoffCopy', metaclass: 'Property',
    properties: { name: ['alternate copy'], type: [{ ref: 'Book' }] },
  });
  const refs = (...ids) => ids.map(ref => ({ ref }));
  transaction.model.setRecordProperty(uri, 'Handoff', 'memberEnd', refs('handoffCopy', 'handoffStaff', 'handoffBook', 'handoffMember'));
  transaction.model.setRecordProperty(uri, 'Handoff', 'ownedEnd', refs('handoffMember', 'handoffBook', 'handoffStaff', 'handoffCopy'));
  const review = structuredClone(workspace.views.find(view => view.id === 'staff-review'));
  review.occurrences.at(-1).associationEndBindings.push({ end: libraryRef('handoffCopy'), occurrence: 'Book' });
  transaction.replaceView(review);
  transaction.commit();
  for (const [view, previous] of [['handoff', before], ['staff-review', beforeReview]]) {
    const [current] = projection(repository.snapshot(), view).naryAssociations;
    assert.equal(current.presentationId, previous.presentationId);
    assert.deepEqual(current.ends.map(item => item.end.ref), ['handoffCopy', 'handoffStaff', 'handoffBook', 'handoffMember']);
    for (const old of previous.legs) {
      assert.equal(current.legs.find(leg => leg.end.ref === old.end.ref).presentationId, old.presentationId);
    }
  }
});

test('standalone native JSON and XMI contain the Association but no generated hub or leg IDs', () => {
  const workspace = libraryHandoffWorkspace();
  const [binding] = projection(workspace).naryAssociations;
  const interchange = exportNativeXmi(workspace.model, { profile: nativeXmiProfile });
  assert.match(JSON.stringify(interchange), /Handoff/);
  const model = JSON.stringify(projection(workspace).workspace.model);
  assert.equal(model.includes(binding.hub.presentationId), false);
  assert.ok(binding.legs.every(leg => !JSON.stringify(interchange).includes(leg.presentationId)));
});

test('n-ary projection reports unsupported aggregation and bounded work before layout', () => {
  const workspace = libraryHandoffWorkspace();
  assert.throws(() => projection(workspace, 'handoff', { showAssociations: true }), code('native-association-arity-unsupported'));
  assert.throws(() => projection(workspace, 'handoff', { ...options, maxAssociationSteps: 1 }), code('native-association-view-budget'));
  source(workspace, 'handoffBook').properties.aggregation = ['shared'];
  assert.throws(() => projection(workspace), code('Association-binary_associations'));
});

test('all four diagram directions attach measured legs to the diamond and retain target navigation', async () => {
  const workspace = libraryHandoffWorkspace();
  for (const renderer of ['inkstick', 'excalidraw']) {
    for (const direction of ['up', 'down', 'left', 'right']) {
      const { image, projection: result } = await renderNativeClassView(workspace, 'handoff', { ...options, renderer, direction });
      const [binding] = result.naryAssociations;
      const hub = image.layout.nodes.find(node => node.node.id === binding.presentationId);
      assert.ok(hub.width > 44);
      assert.match(image.svg, /Loan handoff/);
      for (const leg of image.layout.edges) {
        const start = leg.points[0];
        const dx = start.x - (hub.x + hub.width / 2), dy = start.y - (hub.y + 22);
        assert.equal(Math.abs(dx) + Math.abs(dy), 16);
        assert.ok(leg.points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)));
        const expected = leg.edge.navigation === 'target' ? 'open' : 'non-navigable';
        assert.ok(image.svg.includes(`data-edge="${leg.edge.id}" data-kind="association" data-source-marker="none" data-target-marker="${expected}"`));
      }
    }
  }
});

test('changed seeds change hub artwork while preserving the native n-ary bindings', async () => {
  const workspace = libraryHandoffWorkspace();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const render = seed => renderNativeClassView(workspace, 'handoff', { ...options, renderer, seed });
    const initial = await render(72);
    const repeated = await render(72);
    const changed = await render(73);
    assert.equal(initial.image.svg, repeated.image.svg);
    assert.notEqual(initial.image.svg, changed.image.svg);
    assert.deepEqual(initial.projection.naryAssociations, changed.projection.naryAssociations);
  }
});
