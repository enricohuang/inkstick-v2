import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/activity-fork-join.json', import.meta.url)));
const routes = edges => edges.map(({ from, to, kind }) => [from, to, kind]);

test('the builder and JSON preserve distinct ForkNode and JoinNode identities', () => {
  const built = diagram('activity', { title: example.title, seed: example.seed });
  for (const node of example.nodes) built.node(node.kind, node.id, node.label);
  for (const edge of example.edges) built.connect(edge.from, edge.to, edge.kind);
  assert.deepEqual(built.build(), parseModel(example));
  assert.equal(validateModel({ type: 'class', nodes: [{ id: 'bar', kind: 'fork' }] }).ok, false);
});

for (const renderer of rendererNames) {
  test(`fork and join bars use exact measured faces in ${renderer}`, async () => {
    for (const direction of ['down', 'right', 'up', 'left']) {
      const horizontal = direction === 'down' || direction === 'up';
      const { svg, layout } = await render({ ...example, direction }, { renderer });
      assert.deepEqual(routes(layout.edges.map(item => item.edge)), routes(example.edges));
      for (const { node, x, y, width, height } of layout.nodes.filter(item =>
        item.node.kind === 'fork' || item.node.kind === 'join')) {
        assert.deepEqual([width, height], horizontal ? [110, 12] : [12, 110]);
        assert.ok(svg.includes(`data-workflow-shape="${node.kind}"`));
        for (const { edge, points } of layout.edges) {
          const point = edge.from === node.id ? points[0] : edge.to === node.id ? points.at(-1) : undefined;
          if (!point) continue;
          const fixed = horizontal ? point.y - y : point.x - x;
          const varying = horizontal ? point.x - x : point.y - y;
          assert.ok(fixed === 0 || fixed === 12);
          assert.ok(varying >= 3 && varying <= 107);
        }
      }
    }
  });
}

test('a shared fork/join view keeps seeded strokes repeatable', async () => {
  const first = await render(example);
  assert.equal((await render(example)).svg, first.svg);
  assert.notEqual((await render({ ...example, seed: example.seed + 1 })).svg, first.svg);
});
