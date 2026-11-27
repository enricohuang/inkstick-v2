import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, edgeNotation, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const source = await readFile(new URL('../examples/component-interfaces.json', import.meta.url), 'utf8');
const input = JSON.parse(source);

test('Component interface roles agree across JSON and the builder', () => {
  const built = diagram('component', { direction: 'right' })
    .component('Gateway', 'Payment gateway').node('provided-interface', 'Approval', 'Approval API')
    .component('Checkout').node('required-interface', 'Rates', 'Currency rates')
    .connect('Gateway', 'Approval', 'connector').connect('Checkout', 'Rates', 'connector').build();
  assert.deepEqual(built, parseModel(input));
});

test('only Class interfaces may choose circle classifier notation', () => {
  const result = validateModel({ type: 'component', nodes: [{ id: 'API', kind: 'interface', interfaceNotation: 'circle' }] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['interface-circle-owner', 'nodes.0.interfaceNotation']]);
});

for (const renderer of rendererNames) test(`named ball and socket stems meet the glyphs in ${renderer}`, async () => {
  const { layout, svg } = await render(input, { renderer });
  assert.match(svg, /data-interface-symbol="provided"/);
  assert.match(svg, /data-interface-symbol="required"/);
  assert.match(svg, />Currency rates<\/text>/);
  for (const { edge, points } of layout.edges) {
    const symbol = layout.nodes.find(node => node.node.id === edge.to);
    const endpoint = points.at(-1);
    assert.equal(endpoint.x, symbol.x + symbol.width / 2 - 12);
    assert.equal(endpoint.y, symbol.y + 18);
  }
  assert.deepEqual(layout.nodes.find(node => node.node.id === 'Rates').interfaceOpening, { x: 1, y: 0 });
  assert.equal((await render(input, { renderer })).svg, svg);
  assert.notEqual((await render({ ...input, seed: 91 }, { renderer })).svg, svg);
});

test('the Class realization stem bypasses the measured name band in an upward layout', async () => {
  const model = diagram('class', { direction: 'up' }).class('Payment')
    .interface('Authorization', 'Authorization for a payment across several connected services', { interfaceNotation: 'circle' })
    .realize('Payment', 'Authorization').build();
  const { layout, svg } = await render(model);
  const { edge, points } = layout.edges[0];
  const symbol = layout.nodes[1];
  assert.equal(edgeNotation(edge).target, 'triangle');
  assert.equal(edge.kind, 'realization');
  assert.match(svg, /data-kind="realization" data-source-marker="none" data-target-marker="none"/);
  assert.ok(symbol.header.length > 1);
  assert.equal(points.at(-1).y, symbol.y + 18);
  assert.ok(points.some(point => point.x < symbol.x || point.x > symbol.x + symbol.width));
  for (const [index, point] of points.slice(1).entries()) {
    assert.ok(point.x === points[index].x || point.y === points[index].y);
  }
});
