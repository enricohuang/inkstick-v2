import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/map-entry-endpoints.json', import.meta.url), 'utf8'));
const near = (actual, expected) => Math.abs(actual - expected) < 0.02;

function checkRowPoint(layout, placed, end, offset = 0) {
  const node = layout.nodes.find(({ node }) => node.id === placed.edge[end]);
  const row = node.mapTable.rows.find(row => row.key === placed.edge[end + 'Entry']);
  const point = end === 'from' ? placed.points[0] : placed.points.at(-1);
  assert.ok(near(point.x, node.x) || near(point.x, node.x + node.width));
  assert.ok(near(point.y, node.y + node.headerHeight + row.offset + row.height / 2 + offset));
}

test('keyed endpoints retain semantic owners and locate unknown keys', () => {
  const original = example.edges[0];
  const edge = exportXmi(example).model.edges[0];
  assert.equal(edge.from, original.from);
  assert.equal(edge.to, original.to);
  assert.equal(edge.fromEntry, original.fromEntry);
  assert.equal(edge.toEntry, original.toEntry);
  const invalid = validateModel({ ...example, edges: [{ ...original, fromEntry: 'Queued' }] });
  assert.deepEqual(invalid.diagnostics.map(({ code, path }) => [code, path]), [['map-entry-reference', 'edges.0.fromEntry']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} routes measured Map row ends in all four directions`, async () => {
    for (const direction of ['right', 'left', 'down', 'up']) {
      const { layout, svg } = await render({ ...example, direction }, { renderer, metadata: false });
      const [edge] = layout.edges;
      checkRowPoint(layout, edge, 'from');
      checkRowPoint(layout, edge, 'to');
      assert.ok(edge.points.every(point => point.x >= 0 && point.x <= layout.width && point.y >= 0 && point.y <= layout.height));
      assert.match(svg, /Dispatch::queued directed-association Receiving::opened/);
      assert.ok(layout.nodes.every(node => node.ports.length === 0));
    }
  });

  test(`${renderer} separates both ends of a self-link at the same Map key`, async () => {
    const left = example.nodes[0];
    const graph = { ...example, nodes: [left], edges: [
      { id: 'repeat', kind: 'dependency', from: left.id, to: left.id, fromEntry: 'queued', toEntry: 'queued' },
    ] };
    const { layout } = await render(graph, { renderer, metadata: false });
    const [edge] = layout.edges;
    checkRowPoint(layout, edge, 'from', -8);
    checkRowPoint(layout, edge, 'to', 8);
    const exterior = layout.nodes[0].x + layout.nodes[0].width;
    assert.ok(edge.points.every(point => point.x >= exterior - 0.02));
  });
}
