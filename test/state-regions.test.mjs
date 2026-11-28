import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/state-regions.json', import.meta.url)));
const roles = edges => edges.map(({ from, to, kind }) => [from, to, kind]);
const byId = (layout, id) => layout.nodes.find(item => item.node.id === id);

test('State frames and Region ownership share canonical and builder models', () => {
  const { type, nodes, edges, ...options } = example;
  const builder = diagram(type, options);
  for (const { id, kind, label, ...properties } of nodes) {
    if (kind === 'region') builder.region(id, label, properties);
    else builder.node(kind, id, label, properties);
  }
  for (const { from, to, kind, ...caption } of edges) builder.connect(from, to, kind, caption);
  assert.deepEqual(builder.build(), parseModel(example));
});

for (const renderer of rendererNames) {
  test(`State Regions share equal cross-axis span and keep named Transitions in ${renderer}`, async () => {
    for (const mode of ['stacked', 'side-by-side']) {
      const model = structuredClone(example);
      model.nodes[0].regionLayout = mode;
      const { layout, svg } = await render(model, { renderer });
      const parent = byId(layout, 'locker'), door = byId(layout, 'door'), indicator = byId(layout, 'indicator');
      const [separator] = layout.separators;
      assert.equal(layout.separators.length, 1);
      assert.deepEqual([separator.state, separator.before, separator.after], ['locker', 'door', 'indicator']);
      if (mode === 'stacked') {
        assert.equal(door.x, indicator.x);
        assert.equal(door.width, indicator.width);
        assert.equal(door.y + door.height, indicator.y);
        assert.equal(separator.orientation, 'horizontal');
        assert.equal(separator.points[0].y, indicator.y);
      } else {
        assert.equal(door.y, indicator.y);
        assert.equal(door.height, indicator.height);
        assert.equal(door.x + door.width, indicator.x);
        assert.equal(separator.orientation, 'vertical');
        assert.equal(separator.points[0].x, indicator.x);
      }
      for (const vertex of layout.nodes.filter(item => item.depth === 2)) {
        const region = byId(layout, vertex.node.parent);
        assert.ok(vertex.x > region.x && vertex.x + vertex.width < region.x + region.width);
        assert.ok(vertex.y > region.y && vertex.y + vertex.height < region.y + region.height);
      }
      assert.deepEqual(roles(layout.edges.map(item => item.edge)), roles(model.edges));
      assert.match(svg, /report unlocked/);
      assert.match(svg, /data-state-region-separator="locker"/);
      const selected = layout.edges[2].labels[0];
      assert.ok(selected.x > parent.x && selected.x + selected.width < parent.x + parent.width);
    }
  });
}

test('cross-Region Transition routes are orthogonal with finite points and a visible self loop', async () => {
  const model = structuredClone(example);
  model.edges.push({ from: 'flashing', to: 'flashing', kind: 'transition', trigger: 'repeat' });
  const { layout } = await render(model);
  for (const edge of layout.edges) {
    assert.ok(edge.points.length >= 2);
    edge.points.forEach((point, index) => {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
      if (index > 0) {
        const previous = edge.points[index - 1];
        assert.ok(previous.x === point.x || previous.y === point.y);
      }
    });
  }
  assert.ok(layout.edges.at(-1).points.length > 2);
});

test('regionLayout requires Region children of the named frame', () => {
  const result = validateModel({
    type: 'state',
    nodes: [
      { id: 'frame', kind: 'state', regionLayout: 'stacked' },
      { id: 'child', kind: 'state', parent: 'frame' },
    ],
  });
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.path]), [
    ['state-region-layout', 'nodes.0.regionLayout'],
  ]);
});
