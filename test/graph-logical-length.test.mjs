import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/graph-logical-length.json', import.meta.url), 'utf8'));
const span = points => Math.hypot(points.at(-1).x - points[0].x, points.at(-1).y - points[0].y);

for (const renderer of rendererNames) {
  test(`${renderer} lengthens the requested rank and preserves its neighboring measured gap`, async () => {
    const drawing = await render(model, { renderer });
    const [first, second] = drawing.layout.edges;
    assert.equal(span(first.points), 228);
    assert.equal(span(second.points), 100);
    const nodes = new Map(drawing.layout.nodes.map(node => [node.node.id, node]));
    const middle = nodes.get('Logbook');
    assert.equal(first.points.at(-1).x, middle.x);
    assert.equal(second.points[0].x, middle.x + middle.width);
    assert.deepEqual(drawing.layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Depot', 'Logbook'], ['Logbook', 'Archive']]);
  });
}

for (const direction of ['right', 'left', 'down', 'up']) {
  test(`the ${direction} rank applies custom logical spacing independently of semantic ends`, async () => {
    const input = {
      ...model, direction, spacing: 111, nodes: model.nodes.slice(0, 2),
      edges: [{ ...model.edges[0], layout: { direction, length: 3 } }],
    };
    const drawing = await render(input);
    assert.equal(span(drawing.layout.edges[0].points), 258);
    const [from, to] = [drawing.layout.edges[0].points[0], drawing.layout.edges[0].points.at(-1)];
    const [dx, dy] = { right: [258, 0], left: [-258, 0], down: [0, 258], up: [0, -258] }[direction];
    assert.deepEqual([to.x - from.x, to.y - from.y], [dx, dy]);
    assert.equal(drawing.layout.edges[0].edge.from, 'Depot');
    assert.equal(drawing.layout.edges[0].edge.to, 'Logbook');
  });
}

test('preexisting caption clearance and self-loop geometry take priority over short length requests', async () => {
  const input = { ...model, nodes: model.nodes.slice(0, 2), edges: [{ ...model.edges[0] }] };
  const edge = input.edges[0];
  edge.label = 'The receipt travels from the staffed dispatch depot to the logbook';
  edge.layout = { direction: 'right', length: 2 };
  const short = await render(input);
  edge.layout.length = 4;
  const long = await render(input);
  assert.deepEqual(long.layout.edges[0].points, short.layout.edges[0].points);
  edge.to = edge.from;
  const loop = await render(input);
  edge.layout.length = 2;
  assert.deepEqual((await render(input)).layout.edges[0].points, loop.layout.edges[0].points);
});

test('logical lengths are bounded integers and survive drawing exchange', () => {
  for (const length of [0, -1, 1.5, 8001, '3']) {
    const invalid = validateModel({ ...model, edges: [{ ...model.edges[0], layout: { direction: 'right', length } }] });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.diagnostics[0].path, 'edges.0.layout.length');
  }
  assert.deepEqual(exportXmi(model).model.edges.map(edge => edge.layout), model.edges.map(edge => edge.layout));
});
