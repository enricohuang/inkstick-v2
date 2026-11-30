import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, mixedClassifierKinds, mixedStateKinds, mixedViewNotation, render, validate } from '@inkstick/core';

test('a canonical mixed Class sheet renders each kind and preserves the relationship model', async () => {
  const model = JSON.parse(await readFile(new URL('../examples/mixed-structural-view.json', import.meta.url), 'utf8'));
  const input = validate(model);
  assert.equal(input.ok, true);
  assert.equal(input.diagram.mixedView, true);
  assert.equal(validate({ ...model, mixedView: undefined }).ok, false);
  assert.ok(mixedClassifierKinds.has('component'));
  assert.ok(mixedStateKinds.includes('state') && !mixedStateKinds.includes('region'));
  assert.ok(mixedViewNotation.nodes.includes('actor') && !mixedViewNotation.edges.includes('transition'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(model, { renderer });
    assert.deepEqual(result.layout.nodes.map(({ node }) => [node.id, node.kind]), model.nodes.map(n => [n.id, n.kind]));
    assert.deepEqual(result.layout.edges.map(({ edge }) => edge), input.diagram.edges);
    assert.ok(result.layout.edges.every(edge => edge.points.length >= 2 && edge.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))));
    assert.ok(result.svg.includes('data-edge="preview" data-kind="view-connection"'));
  }
});

test('mixed Object builders keep flat behavioral symbols and the selected edition policy', () => {
  const object = diagram('object', { mixedView: true }).object('Dispatch').state('Ready')
    .viewConnect('Ready', 'Dispatch', { navigation: 'target' }).build();
  assert.deepEqual(object.nodes.map(n => n.kind), ['object', 'state']);
  assert.equal(validate({
    ...object, nodes: [...object.nodes, { kind: 'state', id: 'Queue', parent: 'Ready' }],
  }).diagnostics.some(d => d.code === 'mixed-state-container'), true);
  assert.equal(validate({
    ...object, edges: [{ from: 'Ready', to: 'Dispatch', kind: 'transition' }],
  }).diagnostics.some(d => d.code === 'notation'), true);
  const sampled = { type: 'class', mixedView: true, nodes: [{ kind: 'entry-point', id: 'Starting' }] };
  assert.equal(validate(sampled).ok, true);
  assert.equal(validate({ ...sampled, umlVersion: '1.4' }).ok, false);
  assert.equal(validate({ type: 'package', mixedView: true, nodes: [{ id: 'Depot', kind: 'package' }] }).ok, false);
});
