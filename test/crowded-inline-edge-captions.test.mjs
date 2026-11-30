import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { extractDiagramMetadata, render } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/crowded-inline-edge-captions.json', import.meta.url)));

function hasContact(points, contact) {
  return points.slice(1).some((b, index) => {
    const a = points[index];
    const span = Math.hypot(b.x - a.x, b.y - a.y);
    return Math.abs(span - Math.hypot(contact.x - a.x, contact.y - a.y) - Math.hypot(b.x - contact.x, b.y - contact.y)) < 1e-6;
  });
}

test('an exterior caption keeps the measured Comment and AssociationClass contacts', async () => {
  for (const engine of ['elk', 'graphviz']) {
    const input = { ...fixture, layoutOptions: { ...fixture.layoutOptions, engine, edgeRouting: 'spline' } };
    const { layout, svg } = await render(input, { metadata: true });
    const placed = layout.edges[2];
    const label = placed.labels[0];
    assert.equal(label.inlineNode, true);
    assert.ok(label.x >= Math.max(...layout.nodes.map(node => node.x + node.width)) ||
      label.y >= Math.max(...layout.nodes.map(node => node.y + node.height)));
    assert.ok(layout.noteLinks.some(link => link.note === 'ReturnReason' && hasContact(placed.points, link.points[0])));
    assert.ok(layout.associationClassLinks.some(link => link.classifier === 'ReviewRecord' && hasContact(placed.points, link.points[0])));
    const edge = extractDiagramMetadata(svg).model.edges[2];
    assert.deepEqual([edge.from, edge.to, edge.kind, edge.associationClass], ['Archive', 'Receive', 'association', 'ReviewRecord']);
  }
});

test('wide parallel ink leaves a gap on every visible shaft across an inline caption', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const { labels, points } = layout.edges[2];
    const caption = labels[0];
    assert.equal(caption.inlineNode, true);
    assert.ok(hasContact(points, { x: caption.x + caption.width / 2, y: caption.y + caption.height / 2 }));
    const shafts = [...svg.matchAll(/<g data-arrow-shaft="\d"[^>]*>([\s\S]*?)<\/g>/g)];
    assert.equal(shafts.length, 2);
    for (const [, markup] of shafts) assert.ok([...markup.matchAll(/<path\b/g)].length >= 2);
  }
});

test('a crowded caption on a self transition retains its ordinary marker and typed behavior', async () => {
  const input = {
    type: 'state', direction: 'down', nodes: [{ id: 'Review', kind: 'state' }],
    edges: [{ id: 'Retry', from: 'Review', to: 'Review', kind: 'transition', labelPlacement: 'node',
      trigger: 'retry', guard: 'validation has not finished', effect: 'record the latest attempt',
      sourceDecoration: 'circle', style: { width: 8 } }],
  };
  const { layout, svg } = await render(input, { metadata: true });
  const placed = layout.edges[0];
  assert.equal(placed.labels[0].inlineNode, true);
  assert.ok(placed.points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)));
  assert.match(svg, /data-edge="Retry"[^>]*data-target-marker="open"/);
  assert.ok(svg.includes('data-source-decoration="circle"'));
  const edge = extractDiagramMetadata(svg).model.edges[0];
  assert.deepEqual([edge.from, edge.to, edge.trigger, edge.guard, edge.effect],
    ['Review', 'Review', 'retry', 'validation has not finished', 'record the latest attempt']);
});
