import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/collections-description-stencil.json', import.meta.url), 'utf8'));

test('a Collections stencil is a graphical leaf in canonical models', () => {
  const model = diagram('deployment').description('collections', 'pending', 'Pending receipts').build();
  assert.equal(model.nodes[0].kind, 'group');
  assert.equal(model.nodes[0].descriptionShape, 'collections');
  const xmi = exportXmi(example);
  assert.equal(xmi.packageCount, 1);
  assert.equal(xmi.relationshipCount, 0);
});

for (const renderer of rendererNames) {
  test(`${renderer} paints the offset collection faces and attaches outside the caption`, async () => {
    const { svg, layout } = await render(example, { renderer, metadata: false });
    assert.equal((svg.match(/data-description-shape="collections"/g) ?? []).length, 2);
    assert.ok(svg.includes('data-frame-pattern="dots"'), 'Seeded dots appear on the drawn faces');
    assert.ok(svg.includes('Pending receipts'));
    const [pending, signed] = layout.nodes;
    const points = layout.edges[0].points;
    const from = points[0], to = points.at(-1);
    assert.equal(from.y, pending.y + 18);
    assert.ok(Math.abs(from.x - pending.x - pending.width / 2 - 32) < 1e-8);
    assert.ok(Math.abs(to.x - signed.x - signed.width / 2 + 32) < 1e-8);
    assert.ok((await render(example, { renderer, metadata: false })).svg === svg, 'The same seed draws identical ink');
  });
}
