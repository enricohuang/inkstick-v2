import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseText, render } from '@inkstick/core';
import { segmentCrossesBox } from '../dist/render/orthogonal-routing.js';

const example = await readFile(new URL('../examples/source-workflow-stencil-notes.ink', import.meta.url), 'utf8');
const epsilon = 0.01;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);
const shift = { left: [-6, 0], right: [6, 0], top: [0, -6], bottom: [0, 6] };
const get = (layout, id) => layout.nodes.find(row => row.node.id === id);

function fixture(activityShape, position, direction) {
  return { type: 'flowchart', direction, nodes: [
    { id: 'work', kind: 'process', label: 'Confirm the receipt', activityShape },
    { id: 'note', kind: 'note', label: 'Keep the original record', noteShape: 'callout', attachment: { of: 'work', position } },
  ] };
}

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} lands on concave and sloped faces instead of the note target box`, async () => {
    for (const [shape, side, cut] of [['input', 'right', -18], ['accept-event', 'left', 18], ['load', 'left', 9], ['save', 'right', -9]]) {
      for (const direction of ['down', 'up', 'left', 'right']) {
        const { layout } = await render(fixture(shape, side, direction), { renderer });
        const owner = get(layout, 'work'), pointer = get(layout, 'note').notePointer;
        assert.equal(pointer.routed, undefined);
        near(pointer.tip.x, owner.x + (side === 'right' ? owner.width : 0) + shift[side][0] + cut);
        near(pointer.tip.y, owner.y + owner.height / 2);
      }
    }
  });

  test(`${renderer} puts a vertical chevron note over a real horn`, async () => {
    for (const position of ['top', 'bottom']) {
      const { layout } = await render(fixture('continuous', position, 'right'), { renderer });
      const owner = get(layout, 'work'), tip = get(layout, 'note').notePointer.tip;
      near(tip.y, owner.y + (position === 'top' ? 0 : owner.height) + shift[position][1]);
      assert.ok([owner.x + 10, owner.x + owner.width - 10].some(x => Math.abs(tip.x - x) < epsilon));
    }
  });

  test(`${renderer} routes timer notes around the caption to the hourglass`, async () => {
    for (const direction of ['down', 'up', 'left', 'right']) {
      for (const position of ['left', 'right', 'top', 'bottom']) {
        const { layout } = await render(fixture('time-event', position, direction), { renderer });
        const owner = get(layout, 'work'), note = get(layout, 'note');
        const leader = layout.edges.find(row => row.derived === 'note-attachment');
        assert.equal(note.notePointer.routed, true);
        assert.equal(leader.edge.to, 'work');
        assert.deepEqual(leader.points[0], note.notePointer.tip);
        const body = { x: owner.x + owner.width / 2 - 17, y: owner.y + owner.height - 38, width: 34, height: 34 };
        const end = leader.points.at(-1);
        assert.ok(end.x >= body.x - epsilon && end.x <= body.x + body.width + epsilon);
        assert.ok(end.y >= body.y - epsilon && end.y <= body.y + body.height + epsilon);
        const top = { x: owner.x, y: owner.y, width: owner.width, height: owner.headerHeight };
        for (let i = 1; i < leader.points.length; i++) assert.ok(!segmentCrossesBox(leader.points[i - 1], leader.points[i], top));
      }
    }
  });
}

test('the compact signal, save and timer notes retain targets in order', async () => {
  const model = parseText(example);
  const notes = model.nodes.filter(node => node.kind === 'note');
  assert.deepEqual(notes.map(note => model.nodes.find(node => node.id === note.attachment.of).label), [
    'Receive the request', 'Persist the receipt', 'Wait for the pickup window',
  ]);
  const first = await render(model);
  assert.equal((await render(example)).svg, first.svg);
  assert.ok(first.layout.nodes.find(row => row.node.id === notes[2].id).notePointer.routed);
});
