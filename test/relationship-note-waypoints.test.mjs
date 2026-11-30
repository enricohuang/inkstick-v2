import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, render, validateModel, xmiIdentity } from '@inkstick/core';

const base = JSON.parse(await readFile(new URL('../examples/relationship-notes.json', import.meta.url)));
const touches = (points, p) => points.some((a, index) => {
  if (index === 0) return false;
  const b = points[index - 1], eps = 0.001;
  return Math.abs((a.x - b.x) * (p.y - b.y) - (a.y - b.y) * (p.x - b.x)) < eps &&
    p.x >= Math.min(a.x, b.x) - eps && p.x <= Math.max(a.x, b.x) + eps &&
    p.y >= Math.min(a.y, b.y) - eps && p.y <= Math.max(a.y, b.y) + eps;
});

test('each relationship note touches its exact parallel or reversed semantic edge', async () => {
  for (const engine of ['elk', 'graphviz']) {
    const { svg, layout } = await render({ ...base, layoutOptions: { engine } });
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.id, edge.from, edge.to, edge.kind]),
      base.edges.map(edge => [edge.id, edge.from, edge.to, edge.kind]));
    for (const [index, link] of layout.noteLinks.entries()) {
      const edge = layout.edges[link.edgeIndex];
      assert.equal(index, link.edgeIndex);
      assert.ok(touches(edge.points, link.points[0]), edge.edge.id);
      assert.match(svg, new RegExp('data-note-owner="' + link.note + '" data-note-edge="' + edge.edge.id + '"'));
    }
    const callout = layout.nodes.find(node => node.node.id === 'Review');
    assert.equal(callout.notePointer.of, 'posts');
  }
});

test('a relationship attachment uses the typed XMI edge identity and rejects an unknown edge ID', async () => {
  const component = diagram('component').node('component', 'Bus').node('component', 'Service')
    .connect('Bus', 'Service', 'dependency', { id: 'routes' })
    .note('Source', 'Verify routing policy', { attachment: { edge: 'routes' } }).build();
  const xmi = exportXmi(component);
  assert.equal(xmi.commentCount, 1);
  assert.equal(xmi.relationshipCount, 1);
  assert.match(xmi.xml, new RegExp('annotatedElement="' + xmiIdentity('edge', 'routes') + '"'));
  const loop = diagram('class').class('Entry').connect('Entry', 'Entry', 'dependency', { id: 'self' })
    .note('Procedure', 'Check again', { attachment: { edge: 'self', position: 'left' } }).build();
  const { layout } = await render(loop);
  assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Entry', 'Entry']]);
  assert.ok(touches(layout.edges[0].points, layout.noteLinks[0].points[0]));
  const invalid = validateModel({ ...component, edges: [] });
  assert.ok(invalid.diagnostics.some(row => row.code === 'note-attachment' && row.path.endsWith('.attachment.edge')));
});
