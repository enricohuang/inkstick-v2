import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render } from '@inkstick/core';
import { segmentCrossesBox } from '../dist/render/orthogonal-routing.js';

const axes = (a, b) => [Math.sign(b.x - a.x), Math.sign(b.y - a.y)];
const segments = points => points.slice(1).map((point, index) => [points[index], point]);

test('polyline shortens visible interior runs while preserving node positions and terminal tangents', async () => {
  const model = JSON.parse(await readFile(new URL('../examples/polyline-graph-routes.json', import.meta.url), 'utf8'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const normal = (await render({ ...model, layoutOptions: { edgeRouting: 'orthogonal' } }, { renderer })).layout;
    const { layout } = await render(model, { renderer });
    assert.deepEqual(layout.nodes, normal.nodes);
    assert.ok(layout.edges.some(edge => segments(edge.points).some(([a, b]) => a.x !== b.x && a.y !== b.y)));
    for (const [index, { edge, points }] of layout.edges.entries()) {
      const original = normal.edges[index].points;
      assert.deepEqual([points[0], points.at(-1)], [original[0], original.at(-1)]);
      assert.deepEqual(axes(points[0], points[1]), axes(original[0], original[1]));
      assert.deepEqual(axes(points.at(-2), points.at(-1)), axes(original.at(-2), original.at(-1)));
      for (const node of layout.nodes.filter(node => node.node.id !== edge.from && node.node.id !== edge.to))
        assert.ok(segments(points).every(([a, b]) => !segmentCrossesBox(a, b, node)));
    }
  }
});

test('polyline retains the relationship waypoint and the caption that shares its route', async () => {
  const model = diagram('class').class('Conveyor').class('Dispatch').class('Packing')
    .connect('Conveyor', 'Packing', 'dependency', { id: 'packs', label: 'hands off the parcel' })
    .connect('Conveyor', 'Dispatch', 'dependency')
    .note('Check', 'Scan the seal before packing.', { attachment: { edge: 'packs', position: 'left' } })
    .build();
  const natural = (await render(model)).layout;
  const { layout } = await render({ ...model, layoutOptions: { edgeRouting: 'polyline' } });
  const edge = layout.edges.find(item => item.edge.id === 'packs');
  const original = natural.edges.find(item => item.edge.id === 'packs');
  const waypoint = layout.noteAnchors[0].point;
  assert.deepEqual(edge.labels, original.labels);
  assert.deepEqual(layout.noteLinks[0].points[0], waypoint);
  assert.ok(edge.points.some(point => point.x === waypoint.x && point.y === waypoint.y));
});
