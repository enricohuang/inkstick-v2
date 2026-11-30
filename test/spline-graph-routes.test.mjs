import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render } from '@inkstick/core';
import { clearFilletRadii, filletPath } from '../dist/render/route-fillets.js';

test('both styles draw deterministic curved shafts around measured graphs', async () => {
  const model = JSON.parse(await readFile(new URL('../examples/spline-graph-routes.json', import.meta.url), 'utf8'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(model, { renderer });
    const polyline = await render({ ...model, layoutOptions: { edgeRouting: 'polyline' } }, { renderer });
    assert.deepEqual(layout.nodes, polyline.layout.nodes);
    assert.deepEqual(layout.edges.map(edge => edge.points), polyline.layout.edges.map(edge => edge.points));
    const pack = layout.edges.find(({ edge }) => edge.id === 'pack');
    assert.ok(pack.cornerRadii.some(radius => radius > 0));
    assert.ok(filletPath(pack.points, pack.cornerRadii).includes('Q '));
    const send = layout.edges.find(({ edge }) => edge.id === 'send');
    assert.equal(send.shaftCornerRadii.length, 2);
    assert.ok(send.shaftCornerRadii.every(shaft => shaft.some(radius => radius > 0)));
    assert.ok(svg.includes('data-arrow-shaft="0"') && svg.includes('data-arrow-shaft="1"'));
    assert.equal(svg === polyline.svg, false);
    assert.equal(svg === (await render(model, { renderer })).svg, true);
  }
});

test('a nearby obstacle shortens the fillet and a protected contact keeps its vertex', () => {
  const points = [{ x: 0, y: 20 }, { x: 40, y: 20 }, { x: 40, y: 60 }];
  const natural = clearFilletRadii(points, [], []);
  assert.equal(natural[1], 40 / 3);
  const constrained = clearFilletRadii(points, [{ x: 34, y: 22, width: 4, height: 4 }], []);
  assert.ok(constrained[1] > 0 && constrained[1] < natural[1]);
  assert.deepEqual(clearFilletRadii(points, [], [points[1]]), [0, 0, 0]);
  assert.equal(filletPath(points, [0, 0, 0]), undefined);
});
