import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/state-pseudostates.json', import.meta.url)));
const roles = edges => edges.map(({ from, to, kind }) => [from, to, kind]);
const circleKinds = new Set(['entry-point', 'exit-point', 'history', 'deep-history', 'junction']);

test('pseudostate kinds survive canonical and builder assembly', () => {
  const builder = diagram('state', { title: example.title, seed: example.seed, direction: example.direction });
  for (const { id, kind, label } of example.nodes) builder.node(kind, id, label);
  for (const { from, to, kind, ...options } of example.edges) builder.connect(from, to, kind, options);
  assert.deepEqual(builder.build(), parseModel(example));
  assert.equal(validateModel({ type: 'flowchart', nodes: [{ id: 'remember', kind: 'history' }] }).ok, false);
});

for (const renderer of rendererNames) {
  test(`State transitions terminate on measured pseudostate ink in ${renderer}`, async () => {
    for (const direction of ['right', 'up']) {
      const { svg, layout } = await render({ ...example, direction }, { renderer });
      const placed = new Map(layout.nodes.map(node => [node.node.id, node]));
      assert.deepEqual(roles(layout.edges.map(item => item.edge)), roles(example.edges));
      for (const kind of [...circleKinds, 'choice', 'terminate']) assert.ok(svg.includes(`data-kind="${kind}"`));
      assert.match(svg, />H<\/text>/);
      assert.match(svg, />H\*<\/text>/);
      for (const { edge, points } of layout.edges) {
        const endpoints = [[edge.from, points[0]], [edge.to, points.at(-1)]];
        for (const [id, point] of endpoints) {
          const { node, x, y, width, height } = placed.get(id);
          const dx = point.x - x - width / 2;
          const dy = point.y - y - (['entry-point', 'exit-point'].includes(node.kind) ? 15 : height / 2);
          if (circleKinds.has(node.kind)) {
            assert.ok(Math.abs(Math.hypot(dx, dy) - (node.kind === 'junction' ? 6 : 15)) < 1e-6);
          }
          if (node.kind === 'choice') assert.ok(Math.abs(Math.abs(dx / (width / 2)) + Math.abs(dy / (height / 2)) - 1) < 1e-6);
          if (node.kind === 'terminate') assert.ok(Math.abs(Math.abs(dx) - Math.abs(dy)) < 1e-6);
        }
      }
    }
  });
}
