import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, EdgeStyleSchema, GraphEdgeStyleSchema, parseDiagram, render, rendererNames } from '@inkstick/core';

const graph = JSON.parse(await readFile(new URL('../examples/shared-edge-styles.json', import.meta.url), 'utf8'));

test('named shared and Graph edge schemas reject shape geometry and separate graph-specific fields', () => {
  const style = graph.edges[0].style;
  assert.equal(GraphEdgeStyleSchema.safeParse(style).success, true);
  assert.equal(EdgeStyleSchema.safeParse(style).success, false);
  assert.equal(EdgeStyleSchema.safeParse({ width: 0, headGradient: null }).success, true);
  assert.equal(EdgeStyleSchema.safeParse({ cornerRadius: 3 }).success, false);
  assert.equal(GraphEdgeStyleSchema.safeParse({ parallel: { shafts: [{ color: 'navy' }] } }).success, false);
});

test('parallel Graph strokes share the same canonical ends in both drawing styles', async () => {
  const model = parseDiagram(graph);
  for (const renderer of rendererNames) {
    const { svg, layout } = await render(model, { renderer });
    assert.equal((svg.match(/data-arrow-shaft=/g) ?? []).length, 2);
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to, edge.kind]), [['Loan', 'Stock', 'dependency']]);
    assert.match(svg, /records a return/);
  }
});

test('a Sequence edge passes the shared style and preserves message identity', async () => {
  const style = EdgeStyleSchema.parse({ color: 'navy', headGradient: null, text: { size: 17 } });
  const sequence = diagram('sequence').participant('Loan').participant('Stock')
    .message('Loan', 'Stock', 'Update count', { style }).build();
  assert.deepEqual(sequence.events.map(event => [event.from, event.to]), [['Loan', 'Stock']]);
  for (const renderer of rendererNames) assert.match((await render(sequence, { renderer })).svg, /#000080/);
});
