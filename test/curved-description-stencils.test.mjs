import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, layoutGraph, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/curved-description-stencils.json', import.meta.url), 'utf8'));
const hash = svg => createHash('sha256').update(svg).digest('hex');

test('Cloud and Queue stencils remain graphical and accept UML scope contents', () => {
  const input = diagram('package').description('cloud', 'Transit').within('Transit', scope => scope.package('Order'))
    .description('queue', 'Outbox').build();
  assert.deepEqual(input.nodes.map(({ kind, parent }) => [kind, parent]), [
    ['group', undefined], ['package', 'Transit'], ['group', undefined],
  ]);
  const packet = exportXmi(example);
  assert.equal(packet.packageCount, 2);
  assert.equal(packet.relationshipCount, 0);
  assert.deepEqual(packet.model.nodes.map(node => node.descriptionShape), ['cloud', undefined, 'queue', undefined]);
});

for (const renderer of rendererNames) {
  test(`${renderer} attaches links at the rounded side of each stencil`, async () => {
    for (const [shape, gap] of [['cloud', 5], ['queue', 0]]) {
      const model = diagram('package').description(shape, 'transit', 'Delivery docket').package('handoff', 'Records office')
        .viewConnect('transit', 'handoff', { navigation: 'target', layout: { direction: 'left' } }).build();
      const { nodes, edges } = await layoutGraph(model, { renderer });
      const [tip, next] = edges[0].points;
      assert.ok(Math.abs(tip.x - nodes[0].x - gap) < 0.001, shape);
      assert.equal(tip.y, next.y);
    }
  });

  test(`${renderer} draws the Queue cap and preserves a filled Cloud with measured contents`, async () => {
    const { layout, svg } = await render(example, { renderer });
    assert.match(svg, /data-description-shape="cloud"/);
    assert.match(svg, /data-description-queue-cap="true"/);
    assert.match(svg, /Verify the receipt before sending/);
    assert.equal(hash((await render(example, { renderer })).svg), hash(svg));
    const dots = drawing => /<pattern id="([^"]+)" data-frame-pattern="dots"/.exec(drawing)?.[1];
    const reseeded = await render({ ...example, seed: 59 }, { renderer });
    assert.ok(dots(svg) && dots(reseeded.svg));
    assert.notEqual(dots(reseeded.svg), dots(svg));
    const [cloud, records] = layout.nodes;
    assert.ok(records.y > cloud.y + cloud.headerHeight);
    assert.ok(records.y + records.height < cloud.y + cloud.height);
  });
}
