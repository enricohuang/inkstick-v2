import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, renderText } from '@inkstick/core';

test('Class notes draw dashed marker-free tethers while keeping directed Class edges', async () => {
  const input = JSON.parse(await readFile(new URL('../examples/graph-note-annotations.json', import.meta.url), 'utf8'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    for (const engine of ['elk', 'graphviz']) {
      const { layout, svg } = await render({ ...input, layoutOptions: { engine } }, { renderer });
      assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to, edge.kind]),
        input.edges.map(edge => [edge.from, edge.to, edge.kind]));
      for (const edge of layout.edges) assert.ok(edge.points.length >= 2, edge.edge.id);
      assert.match(svg, /stroke-dasharray=/);
      assert.match(svg, /#427c5d/i);
      assert.match(svg, /Retain every receipt for audit\./);
    }
  }
  const terminal = await renderText(input);
  assert.match(terminal.text, /Review monthly\./);
});

test('a graph note can connect to an Activity cell without adding a control-flow edge', async () => {
  const workflow = diagram('activity', { swimlanes: ['Counter'] })
    .node('swimlane', 'Counter', 'Counter').action('Inspect', 'Inspect request', { parent: 'Counter' })
    .action('Queue', 'Queue request', { parent: 'Counter' })
    .note('Reminder', 'Check the timestamp.', { parent: 'Counter' })
    .connect('Inspect', 'Queue', 'control-flow').connect('Reminder', 'Queue', 'annotation');
  const model = workflow.build();
  const { layout } = await render(model);
  assert.deepEqual(model.edges.map(edge => edge.kind), ['control-flow', 'annotation']);
  assert.ok(layout.edges[1].points.length >= 2);
  assert.equal(layout.nodes.find(node => node.node.id === 'Reminder').node.parent, 'Counter');
});
