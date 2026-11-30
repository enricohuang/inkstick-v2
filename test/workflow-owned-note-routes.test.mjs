import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseModel, render } from '@inkstick/core';
import { segmentCrossesBox } from '../dist/render/orthogonal-routing.js';

const example = JSON.parse(await readFile(new URL('../examples/workflow-owned-notes.json', import.meta.url), 'utf8'));
const lanes = {
  type: 'activity', swimlanes: ['intake', 'archive'],
  nodes: [
    { id: 'intake', kind: 'swimlane' }, { id: 'archive', kind: 'swimlane' },
    { id: 'receive', kind: 'action', parent: 'intake' }, { id: 'file', kind: 'action', parent: 'archive' },
  ],
  edges: [{ id: 'handoff', from: 'receive', to: 'file', kind: 'control-flow', label: 'Inspect seal' }],
};
const box = (layout, id) => layout.nodes.find(row => row.node.id === id);
const within = (note, owner) => note.x >= owner.x && note.y >= owner.y &&
  note.x + note.width <= owner.x + owner.width + 0.01 && note.y + note.height <= owner.y + owner.height + 0.01;
const reaches = (point, route) => route.slice(1).some((end, i) => {
  const start = route[i], dx = end.x - start.x, dy = end.y - start.y;
  return Math.abs((point.x - start.x) * dy - (point.y - start.y) * dx) < 0.01 &&
    point.x >= Math.min(start.x, end.x) - 0.01 && point.x <= Math.max(start.x, end.x) + 0.01 &&
    point.y >= Math.min(start.y, end.y) - 0.01 && point.y <= Math.max(start.y, end.y) + 0.01;
});

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} keeps owned notes in their lane and aligns a standalone note to its receiver`, async () => {
    for (const direction of ['down', 'up', 'left', 'right']) {
      const input = { ...lanes, direction, nodes: [...lanes.nodes, {
        id: 'guide', kind: 'note', parent: 'archive', noteShape: 'callout',
        attachment: { of: 'receive', position: 'left' },
      }] };
      const { layout } = await render(input, { renderer });
      const note = box(layout, 'guide'), owner = box(layout, 'archive'), receiver = box(layout, 'receive');
      assert.ok(within(note, owner));
      const center = direction === 'down' || direction === 'up'
        ? row => row.y + row.height / 2 : row => row.x + row.width / 2;
      assert.ok(Math.abs(center(note) - center(receiver)) < 0.01);
      const leader = layout.edges.find(route => route.edge.from === 'guide');
      assert.equal(leader.edge.to, 'receive');
      assert.equal(leader.derived, 'note-attachment');
      assert.deepEqual(leader.points[0], note.notePointer.tip);
    }
  });

  test(`${renderer} receives cross-partition and reversed relationship notes with preserved IDs`, async () => {
    for (const direction of ['down', 'right', 'up', 'left']) {
      const input = parseModel({ ...example, direction });
      const { layout, svg } = await render(input, { renderer });
      assert.deepEqual(layout.edges.filter(route => !route.derived).map(route => route.edge), input.edges);
      for (const note of layout.nodes.filter(row => row.node.kind === 'note'))
        assert.ok(within(note, box(layout, note.node.parent)), note.node.id);
      const named = layout.edges.find(route => route.edge.from === 'receiving-context');
      assert.equal(named.edge.to, 'receive');
      const link = layout.noteLinks.find(link => link.note === 'audit-record');
      assert.equal(layout.edges[link.edgeIndex].edge.id, 'recheck');
      assert.ok(reaches(link.points[0], layout.edges[link.edgeIndex].points), direction);
      const scope = layout.edges.find(route => route.edge.from === 'scope-criteria');
      assert.equal(scope.edge.to, 'checks-archive');
      const tip = scope.points.at(-1);
      assert.ok(['checks-intake', 'checks-archive'].map(id => box(layout, id)).some(row =>
        Math.abs(tip.y - row.y - row.height) < 0.01 && tip.x >= row.x && tip.x <= row.x + row.width));
      assert.ok(svg.includes('data-callout-target="receive"'), direction);
    }
  });
}

test('first explicit note leader provides rank affinity and preserves later edge directions', async () => {
  const input = parseModel({ ...lanes, nodes: [...lanes.nodes, { id: 'named', kind: 'note', parent: 'archive' }], edges: [
    ...lanes.edges,
    { from: 'receive', to: 'named', kind: 'annotation' },
    { from: 'named', to: 'file', kind: 'annotation' },
  ] });
  const { layout } = await render(input);
  const center = row => row.y + row.height / 2;
  assert.ok(Math.abs(center(box(layout, 'named')) - center(box(layout, 'receive'))) < 0.01);
  assert.ok(Math.abs(center(box(layout, 'file')) - center(box(layout, 'receive'))) > 1);
  assert.deepEqual(layout.edges.map(route => route.edge), input.edges);
});

test('owned scope notes avoid the lane title when reaching its outer heading face', async () => {
  const input = { ...lanes, nodes: [...lanes.nodes, {
    id: 'title-note', kind: 'note', parent: 'archive', attachment: { of: 'archive', position: 'top' },
  }] };
  const { layout } = await render(input);
  const frame = box(layout, 'archive'), route = layout.edges.find(row => row.edge.from === 'title-note');
  assert.ok(within(box(layout, 'title-note'), frame));
  assert.equal(route.points.at(-1).y, frame.y);
  const title = { x: frame.x + 1, y: frame.y + 1, width: frame.width - 2, height: frame.lane.headerSize - 2 };
  for (let index = 1; index < route.points.length; index++)
    assert.ok(!segmentCrossesBox(route.points[index - 1], route.points[index], title));
});
