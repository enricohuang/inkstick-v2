import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, extractDiagramMetadata, navigationDirections, relationshipViewKind, render, validate } from '@inkstick/core';

test('only a Link selects an independent relationship view kind', () => {
  assert.equal(relationshipViewKind({ kind: 'link' }), 'association');
  assert.equal(relationshipViewKind({ kind: 'link', linkNotation: 'aggregation' }), 'aggregation');
  assert.equal(relationshipViewKind({ kind: 'association', linkNotation: 'aggregation' }), 'association');
  assert.equal(relationshipViewKind({ kind: 'transition' }), 'transition');
});

test('public navigation values match the allowed canonical Link values', () => {
  assert.deepEqual(navigationDirections, ['none', 'source', 'target', 'both']);
  const base = {
    type: 'object', nodes: [{ id: 'A', kind: 'object' }, { id: 'B', kind: 'object' }],
  };
  for (const navigation of navigationDirections)
    assert.equal(validate({ ...base, edges: [{ from: 'A', to: 'B', kind: 'link', navigation }] }).ok, true);
  assert.equal(validate({ ...base, edges: [{ from: 'A', to: 'B', kind: 'link', navigation: 'right' }] }).ok, false);
});

test('a composition view retains Link identity and targets in both renderers', async () => {
  const model = diagram('object', { direction: 'left' })
    .node('object', 'Archive').node('object', 'Receipt')
    .link('Archive', 'Receipt', { id: 'filed', linkNotation: 'composition', navigation: 'target' }).build();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(model, { renderer, metadata: true });
    assert.match(svg, /data-edge="filed" data-kind="link" data-source-marker="diamond-filled" data-target-marker="open"/);
    const [edge] = extractDiagramMetadata(svg).model.edges;
    assert.deepEqual([edge.kind, edge.from, edge.to, relationshipViewKind(edge)], ['link', 'Archive', 'Receipt', 'composition']);
  }
});
