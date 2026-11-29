import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, layoutGraph, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/robustness-description-stencils.json', import.meta.url), 'utf8'));

test('Boundary, Control and Entity stencils keep passive drawing roles', () => {
  const model = diagram('deployment').description('boundary', 'counter')
    .description('control', 'check').description('entity', 'receipt').build();
  assert.deepEqual(model.nodes.map(({ kind, descriptionShape }) => [kind, descriptionShape]), [
    ['group', 'boundary'], ['group', 'control'], ['group', 'entity'],
  ]);
  const xmi = exportXmi(example);
  assert.equal(xmi.packageCount, 1);
  assert.equal(xmi.relationshipCount, 0);
  assert.doesNotMatch(xmi.xml, /name="(Receipt counter|Check the signature|Signed receipt)"/);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws all three circular stencil variants with seeded paint`, async () => {
    const { svg } = await render(example, { renderer, metadata: false });
    for (const shape of ['boundary', 'control', 'entity']) assert.ok(svg.includes('data-description-shape="' + shape + '"'));
    assert.match(svg, /Check the signature/);
    assert.match(svg, /#dbe8ef/i);
    assert.equal((await render(example, { renderer, metadata: false })).svg, svg);
    assert.notEqual((await render({ ...example, seed: 44 }, { renderer, metadata: false })).svg, svg);
  });

  test(`${renderer} receives a down link on the shifted Boundary ball above its caption`, async () => {
    const input = diagram('deployment').description('boundary', 'desk', 'Dispatch service counter')
      .node('package', 'archive').viewConnect('desk', 'archive', { layout: { direction: 'down' } }).build();
    const { nodes, edges } = await layoutGraph(input, { renderer });
    const [desk] = nodes, [from] = edges[0].points;
    assert.ok(Math.abs(from.x - desk.x - desk.width / 2 - 26) < 1e-8);
    assert.equal(from.y, desk.y + 16);
  });
}
