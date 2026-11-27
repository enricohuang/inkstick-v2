import assert from 'node:assert/strict';
import test from 'node:test';
import { renderNativeClassView, SemanticDataError } from '@inkstick/core';
import { structuralUmlDiClassifierFragments } from '../dist/semantic/structural-umldi-shapes.js';
import { libraryOperationWorkspace } from '../examples/semantic/library-operation-view.mjs';

const resource = 'urn:example:classifier-fragments';
const code = expected => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === expected);

test('measured classifier fragments bind exact sources while leaving container fragments to assembly', async () => {
  const { projection, image } = await renderNativeClassView(libraryOperationWorkspace(), 'catalogue', { showOperations: true });
  let used = 0;
  const fragments = structuralUmlDiClassifierFragments(projection, image.layout, { resource, consumeWork: () => used++ });
  const classifiers = fragments.bindings.filter(item => item.kind === 'classifier');
  assert.deepEqual(classifiers.map(item => item.element.ref), ['Book', 'RareBook', 'Member']);
  assert.equal(fragments.roots.length, classifiers.length);
  assert.deepEqual(fragments.unmappedPresentations, [projection.nodes.find(item => item.element.ref === 'Library').presentationId]);
  assert.equal(fragments.bindings.find(item => item.memberKey === 'operations.0').element.ref, 'reserve');
  assert.ok(used > fragments.elements.length);
});

test('a native classifier needs one measured glyph with the same presentation identity', async () => {
  const { projection, image } = await renderNativeClassView(libraryOperationWorkspace(), 'catalogue');
  const layout = { ...image.layout, nodes: image.layout.nodes.filter(node => node.node.label !== 'Book') };
  assert.throws(() => structuralUmlDiClassifierFragments(projection, layout, { resource, consumeWork() {} }),
    code('structural-umldi-node-geometry'));
});

test('a native member needs measured rows in its own classifier', async () => {
  const { projection, image } = await renderNativeClassView(libraryOperationWorkspace(), 'catalogue');
  const members = projection.members.map((item, index) =>
    index === 0 ? { ...item, memberKey: 'attributes.99' } : item);
  assert.throws(() => structuralUmlDiClassifierFragments({ ...projection, members }, image.layout, { resource, consumeWork() {} }),
    code('structural-umldi-member-geometry'));
});
