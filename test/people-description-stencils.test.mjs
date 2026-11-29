import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { descriptionShapeDefinitions, diagram, exportXmi, layoutGraph, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/people-description-stencils.json', import.meta.url), 'utf8'));

test('Actor and Business Actor retain their XMI identity beside a graphical Person', () => {
  const model = diagram('deployment').description('actor', 'clerk')
    .description('actor-business', 'office').description('person', 'witness').build();
  assert.deepEqual(model.nodes.map(node => node.kind), ['actor', 'actor', 'group']);
  assert.equal(descriptionShapeDefinitions['actor-business'].keyword, 'actor/');
  const result = exportXmi(example);
  assert.equal((result.xml.match(/xmi:type="uml:Actor"/g) ?? []).length, 2);
  assert.equal(result.relationshipCount, 0);
});

for (const renderer of rendererNames) {
  test(`${renderer} fits route reception to the glyph and bypasses the label below it`, async () => {
    for (const [shape, halfWidth, midline] of [['actor', 25, 37], ['actor-business', 25, 37], ['person', 36, 33]]) {
      const model = diagram('deployment').description(shape, 'witness', 'Receipt witness').artifact('archive')
        .viewConnect('witness', 'archive', { layout: { direction: 'down' } }).build();
      const { nodes, edges } = await layoutGraph(model, { renderer });
      const witness = nodes[0], [tip, next] = edges[0].points;
      assert.equal(tip.y, witness.y + midline);
      assert.ok(Math.abs(Math.abs(tip.x - witness.x - witness.width / 2) - halfWidth) < 0.001);
      assert.equal(tip.y, next.y);
    }
  });

  test(`${renderer} draws the Business Actor slash and exterior prose`, async () => {
    const { svg, layout } = await render(example, { renderer });
    for (const shape of ['actor', 'actor-business', 'person']) assert.ok(svg.includes(`data-description-shape="${shape}"`));
    assert.match(svg, /data-business-actor-slash="true"/);
    assert.match(svg, /data-frame-pattern="dots"/);
    assert.match(svg, /Confirm the signed receipt/);
    assert.deepEqual(layout.nodes.map(node => node.descriptionTop), [86, 86, 78]);
  });
}
