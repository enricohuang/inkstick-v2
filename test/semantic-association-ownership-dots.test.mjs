import assert from 'node:assert/strict';
import test from 'node:test';
import { projectNativeClassView, renderNativeClassView, rendererNames, SemanticDataError } from '@inkstick/core';
import { libraryAssociationWorkspace } from '../examples/semantic/library-association-view.mjs';
import { libraryEndModifiersWorkspace } from '../examples/semantic/library-end-modifiers.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const options = { showAssociations: true, showOwnershipDots: true };
const project = workspace => projectNativeClassView(workspace, 'loan-details', options);

test('dot placement follows the Type occurrence while ownership names the opposite Classifier', () => {
  const projection = project(libraryAssociationWorkspace());
  const [source, target] = projection.associations[0].ends;
  assert.equal(source.occurrenceId, 'book-for-review');
  assert.deepEqual(source.ownership, { kind: 'classifier', owner: libraryRef('Member'), dot: true });
  assert.deepEqual(target.ownership, { kind: 'association', owner: libraryRef('Borrowing'), dot: false });
  assert.equal(projection.diagram.edges[0].endAdornments.source.ownershipDot, true);
  assert.equal(projection.diagram.edges[0].endAdornments.target.ownershipDot, undefined);
});

test('navigable Association-owned ends retain their arrow without a dot', () => {
  const workspace = libraryAssociationWorkspace();
  const association = workspace.model.resources[0].elements.find(item => item.id === 'Borrowing');
  association.properties.navigableOwnedEnd = [{ ref: 'memberEnd' }];
  const projection = project(workspace);
  const adornments = projection.diagram.edges[0].endAdornments;
  assert.deepEqual(adornments.source, { navigation: 'navigable', ownershipDot: true });
  assert.deepEqual(adornments.target, { navigation: 'navigable', wholePart: 'aggregation' });
  assert.equal(projection.associations[0].ends[1].navigationSource, 'navigableOwnedEnd');
});

test('a plain dot touches the typed Classifier border in both backends on all axes', async () => {
  for (const renderer of rendererNames) {
    for (const direction of ['up', 'down', 'left', 'right']) {
      const { image } = await renderNativeClassView(libraryAssociationWorkspace(), 'loan-details', {
        ...options, renderer, direction,
      });
      const [dot] = image.layout.ownershipDots;
      assert.equal(dot.diameter, 6);
      assert.equal(dot.routeInset, 6);
      assert.deepEqual(dot.anchor, image.layout.edges[0].points[0]);
      assert.equal(Math.hypot(dot.center.x - dot.anchor.x, dot.center.y - dot.anchor.y), 3);
      assert.match(image.svg, /data-ownership-dot="source"/);
    }
  }
});

test('qualified ends keep the dot on the inner face and the marker at the outer face', async () => {
  const { image } = await renderNativeClassView(libraryEndModifiersWorkspace(), 'loan-details', {
    ...options, showAssociationQualifiers: true, showAssociationEndModifiers: true, direction: 'right',
  });
  const [dot] = image.layout.ownershipDots;
  const qualifier = image.layout.qualifiers.find(item => item.end === 'from');
  assert.equal(dot.qualified, true);
  assert.equal(dot.routeInset, 0);
  assert.deepEqual(dot.anchor, { x: qualifier.x, y: qualifier.y + qualifier.height / 2 });
  assert.deepEqual(image.layout.edges[0].points[0], { x: qualifier.x + qualifier.width, y: dot.anchor.y });
  assert.match(image.svg, /data-dot-qualified="true"/);
  assert.match(image.svg, /data-association-mark="source" data-mark="open"/);
});

test('the opt-in adds ownership facts without changing roles, model or layout endpoints', () => {
  const workspace = libraryAssociationWorkspace();
  const on = project(workspace);
  const off = projectNativeClassView(workspace, 'loan-details', { showAssociations: true });
  assert.deepEqual(on.workspace, off.workspace);
  assert.equal(off.associations[0].ownershipDots, false);
  assert.ok(off.associations[0].ends.every(item => item.ownership === undefined));
  const withoutDots = end => {
    const { ownershipDot, ...adornments } = end;
    return adornments;
  };
  const a = on.diagram.edges[0].endAdornments;
  const b = off.diagram.edges[0].endAdornments;
  assert.deepEqual([withoutDots(a.source), withoutDots(a.target)], [b.source, b.target]);
});

test('the ownership query respects the shared Association work budget', () => {
  assert.throws(() => projectNativeClassView(libraryAssociationWorkspace(), 'loan-details', {
    ...options, maxAssociationSteps: 6,
  }), error => error instanceof SemanticDataError && error.diagnostics[0].code === 'native-association-view-budget');
});
