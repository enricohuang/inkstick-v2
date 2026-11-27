import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/activity.json', import.meta.url), 'utf8'));

test('Activity builders and JSON retain control and object flow roles', () => {
  const built = diagram('activity', { title: model.title }).initial('Start')
    .action('Order', 'Read the pickup order').objectNode('Code', 'Pickup code').action('Print', 'Print the label')
    .final('Ready').node('flow-final', 'Cancel', '').connect('Start', 'Order').connect('Order', 'Code', 'object-flow')
    .connect('Code', 'Print', 'object-flow').connect('Print', 'Ready')
    .connect('Order', 'Cancel', undefined, { guard: 'order withdrawn' }).build();
  assert.deepEqual(built, parseModel(model));
});

test('object nodes require object flows', () => {
  const input = structuredClone(model);
  input.edges[1].kind = 'control-flow';
  const result = validateModel(input);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['object-node-flow', 'edges.1.kind']]);
});

test('Activity and Flowchart keep separate terminal kinds', () => {
  const result = validateModel({ type: 'activity', nodes: [{ id: 'Stop', kind: 'terminator' }] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['notation', 'nodes.0.kind']]);
});

for (const renderer of rendererNames) test(`each Activity terminal has a measured reception in ${renderer}`, async () => {
  const { svg, layout } = await render(model, { renderer });
  for (const shape of ['initial', 'final', 'flow-final', 'object-node', 'action']) {
    assert.ok(svg.includes(`data-workflow-shape="${shape}"`));
  }
  const boundaries = new Map(layout.nodes.filter(node => ['initial', 'final', 'flow-final'].includes(node.node.kind)).map(node => [node.node.id, node]));
  for (const { edge, points } of layout.edges) for (const [end, point] of [[edge.from, points[0]], [edge.to, points.at(-1)]]) {
    const node = boundaries.get(end);
    if (!node) continue;
    const radius = node.width / 2;
    const actual = Math.hypot(point.x - node.x - radius, point.y - node.y - radius);
    assert.ok(Math.abs(actual - radius) < 0.001);
  }
  assert.match(svg, /\[order withdrawn\]/);
  assert.deepEqual(layout.edges.map(({ edge }) => edge.kind), model.edges.map(edge => edge.kind));
});
