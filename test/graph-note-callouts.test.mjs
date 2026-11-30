import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagram, render, validateModel } from '@inkstick/core';

test('the folded callout and its tether meet without reversing either canonical endpoint', async () => {
  const sides = { right: 'right', down: 'bottom', left: 'left', up: 'top' };
  for (const renderer of ['inkstick', 'excalidraw']) {
    for (const [direction, side] of Object.entries(sides)) {
      const model = diagram('class', { direction }).class('Queue', 'Dispatch queue')
        .note('Review', 'Store one copy', { noteShape: 'callout' })
        .connect('Review', 'Queue', 'annotation').build();
      const { layout, svg } = await render(model, { renderer });
      const note = layout.nodes.find(item => item.node.id === 'Review');
      const annotation = layout.edges[0];
      assert.deepEqual([annotation.edge.from, annotation.edge.to], ['Review', 'Queue']);
      assert.deepEqual(annotation.points[0], note.notePointer.tip);
      assert.equal(note.notePointer.side, side);
      assert.match(svg, new RegExp('data-callout-target="Queue" data-callout-side="' + side + '"'));
      assert.match(svg, /data-kind="annotation"/);
    }
  }
});

test('a callout requires one annotation to a whole element', () => {
  const base = { type: 'class', nodes: [
    { id: 'Comment', kind: 'note', label: 'Audit', noteShape: 'callout' },
    { id: 'Receipt', kind: 'class', ports: [{ id: 'entry', side: 'east' }] },
    { id: 'Other', kind: 'note' },
  ] };
  for (const targets of [[], ['Other'], ['Receipt.entry'], ['Receipt', 'Other']]) {
    const result = validateModel({ ...base,
      edges: targets.map(to => ({ from: 'Comment', to, kind: 'annotation' })) });
    assert.ok(result.diagnostics.some(row => row.code === 'note-shape' && row.path === 'nodes.0.noteShape'), targets);
  }
  const reverse = validateModel({ ...base, edges: [{ from: 'Receipt', to: 'Comment', kind: 'annotation' }] });
  assert.equal(reverse.ok, true);
});
