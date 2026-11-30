import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-nested-swimlanes.json', import.meta.url), 'utf8'));

const inside = (inner, outer) => inner.x >= outer.x && inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
const onBox = ({ x, y }, box) => x >= box.x - 0.01 && x <= box.x + box.width + 0.01 &&
  y >= box.y - 0.01 && y <= box.y + box.height + 0.01 && Math.min(Math.abs(x - box.x),
    Math.abs(y - box.y), Math.abs(x - box.x - box.width), Math.abs(y - box.y - box.height)) < 0.01;

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} lifts nested scopes and their real edge contacts into each lane axis`, async () => {
    for (const direction of ['down', 'right', 'up', 'left']) {
      const { layout, svg } = await render({ ...example, direction }, { renderer, metadata: true });
      const byId = new Map(layout.nodes.map(node => [node.node.id, node]));
      assert.equal(byId.get('check').depth, 3);
      assert.ok(inside(byId.get('check'), byId.get('seal')));
      assert.ok(inside(byId.get('seal'), byId.get('review')));
      assert.ok(inside(byId.get('review'), byId.get('intake')));
      assert.ok(inside(byId.get('file'), byId.get('records')));
      assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), example.edges.map(edge => [edge.from, edge.to]));
      const local = layout.edges.find(({ edge }) => edge.from === 'read');
      const transfer = layout.edges.find(({ edge }) => edge.from === 'check');
      assert.ok(inside(local.labels[0], byId.get('review')));
      assert.ok(inside(transfer.labels[0], byId.get('intake')));
      assert.ok(onBox(local.points.at(-1), byId.get('check')));
      assert.ok(onBox(transfer.points[0], byId.get('check')));
      assert.ok(onBox(transfer.points.at(-1), byId.get('file')));
      assert.equal(extractDiagramMetadata(svg).model.nodes.find(node => node.id === 'check').parent, 'seal');
    }
  });
}

test('graphviz measures an attached Comment inside a nested lane scope', async () => {
  const source = { ...example, layoutOptions: { engine: 'graphviz' }, nodes: [...example.nodes,
    { id: 'receipt-note', kind: 'note', label: 'Check the original seal number', parent: 'seal',
      attachment: { of: 'check', position: 'right' } },
  ] };
  const { layout } = await render(source);
  const byId = new Map(layout.nodes.map(node => [node.node.id, node]));
  assert.ok(inside(byId.get('receipt-note'), byId.get('seal')));
  assert.ok(layout.edges.some(({ edge, derived }) => derived === 'note-attachment' && edge.from === 'receipt-note'));
  assert.deepEqual(layout.edges.filter(({ edge }) => edge.kind === 'control-flow').map(({ edge }) => [edge.from, edge.to]),
    example.edges.map(edge => [edge.from, edge.to]));
});

test('arranged lane ownership still rejects disconnected, cyclic and undeclared roots', () => {
  for (const [id, parent, reason] of [['review', undefined, 'swimlane-ownership'], ['review', 'seal', 'containment-cycle'],
    ['review', 'missing-lane', 'unknown-parent']]) {
    const result = validateModel({ ...example, nodes: example.nodes.map(node => node.id === id ? { ...node, parent } : node) });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(issue => issue.code === reason));
  }
});

test('a cross-lane flow can leave an early child without entering a later sibling', async () => {
  const source = { ...example, edges: example.edges.map(edge => edge.to === 'file' ? { ...edge, from: 'read' } : edge) };
  const { layout } = await render(source);
  const later = layout.nodes.find(node => node.node.id === 'check');
  const outgoing = layout.edges.find(({ edge }) => edge.to === 'file');
  for (const [index, p] of outgoing.points.slice(1).entries()) {
    const q = outgoing.points[index];
    if (Math.abs(p.x - q.x) < 0.001 && p.x > later.x && p.x < later.x + later.width)
      assert.ok(Math.max(p.y, q.y) <= later.y || Math.min(p.y, q.y) >= later.y + later.height);
    if (Math.abs(p.y - q.y) < 0.001 && p.y > later.y && p.y < later.y + later.height)
      assert.ok(Math.max(p.x, q.x) <= later.x || Math.min(p.x, q.x) >= later.x + later.width);
  }
});
