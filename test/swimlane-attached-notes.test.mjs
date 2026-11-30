import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseModel, render } from '@inkstick/core';

const base = JSON.parse(await readFile(new URL('../examples/swimlane-attached-notes.json', import.meta.url)));
const byId = (layout, id) => layout.nodes.find(node => node.node.id === id);
const contained = (child, frame) => child.x >= frame.x && child.y >= frame.y &&
  child.x + child.width <= frame.x + frame.width && child.y + child.height <= frame.y + frame.height;

test('lane note units keep physical placement under every workflow direction', async () => {
  for (const direction of ['down', 'up', 'right', 'left']) {
    for (const engine of ['elk', 'graphviz']) {
      const model = parseModel({ ...base, direction, layoutOptions: { engine } });
      const { layout } = await render(model);
      const note = byId(layout, 'Policy'), target = byId(layout, 'Inspect');
      const callout = byId(layout, 'Check'), queue = byId(layout, 'Queue');
      assert.ok(note.x + note.width <= target.x);
      assert.ok(callout.y >= queue.y + queue.height);
      assert.ok(contained(note, byId(layout, 'Intake')));
      assert.ok(contained(callout, byId(layout, 'Dispatch')));
      assert.equal(callout.notePointer.of, 'Queue');
      assert.equal(callout.notePointer.routed, undefined);
      assert.deepEqual(layout.edges.map(({ edge, derived }) => [edge.from, edge.to, edge.kind, derived]), [
        ['Inspect', 'Queue', 'control-flow', undefined],
        ['Policy', 'Inspect', 'annotation', 'note-attachment'],
      ]);
    }
  }
});

test('floating notes reserve the same lane footprint without adding an annotation edge', async () => {
  const examples = [base, { ...base, type: 'flowchart', nodes: base.nodes.map(node =>
    node.kind === 'action' ? { ...node, kind: 'process' } : node) }];
  for (const sample of examples) {
    const input = structuredClone(sample);
    input.nodes[4].attachment.floating = true;
    const { layout } = await render(input);
    assert.equal(layout.edges.length, 1);
    const note = byId(layout, 'Policy'), target = byId(layout, 'Inspect');
    assert.ok(note.x + note.width <= target.x);
    assert.ok(contained(note, byId(layout, 'Intake')));
  }
});
