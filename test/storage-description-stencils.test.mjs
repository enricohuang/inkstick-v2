import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, layoutGraph, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/storage-description-stencils.json', import.meta.url), 'utf8'));

function insideOval(oval, contents) {
  const rx = oval.width / 2, ry = oval.height / 2;
  const centerX = oval.x + rx, centerY = oval.y + ry;
  for (const x of [contents.x, contents.x + contents.width]) {
    for (const y of [contents.y, contents.y + contents.height]) {
      assert.ok(((x - centerX) / rx) ** 2 + ((y - centerY) / ry) ** 2 <= 1, contents.node.id);
    }
  }
}

test('Storage preserves selected Packages in structural XMI', () => {
  const packet = exportXmi(example);
  assert.equal(packet.packageCount, 2);
  assert.equal(packet.relationshipCount, 0);
  assert.deepEqual(packet.model.nodes.map(({ kind, parent }) => [kind, parent]), [
    ['group', undefined], ['group', 'vault'], ['package', 'drawer'], ['package', undefined],
  ]);
});

for (const renderer of rendererNames) {
  test(`${renderer} lays out nested Storage scopes depth first and fits their rounded boundaries`, async () => {
    const { svg, layout } = await render(example, { renderer });
    assert.equal((svg.match(/data-description-storage="true"/g) ?? []).length, 2);
    assert.match(svg, /Hold the signed copy for audit/);
    const [vault, drawer, receipts] = layout.nodes;
    insideOval(vault, drawer);
    insideOval(drawer, receipts);
    assert.ok(drawer.y > vault.y + vault.headerHeight);
    assert.ok(receipts.y > drawer.y + drawer.headerHeight);
    assert.equal(layout.edges[0].points[0].x, vault.x + vault.width);
  });

  test(`${renderer} reserves an empty Storage scope and connects to its measured ellipse`, async () => {
    const model = diagram('package').description('storage', 'vault', 'Delivery records', { container: true })
      .package('archive', 'Approved receipts').viewConnect('vault', 'archive', { layout: { direction: 'up' } }).build();
    const layout = await layoutGraph(model, { renderer });
    const vault = layout.nodes[0], tip = layout.edges[0].points[0];
    assert.ok(vault.height >= vault.headerHeight + 50);
    assert.ok(Math.abs(tip.x - vault.x - vault.width / 2) < 0.001);
    assert.equal(tip.y, vault.y);
  });

  test(`${renderer} sizes an oval's contents inside an orthogonal State region`, async () => {
    const model = {
      type: 'state',
      nodes: [
        { id: 'job', kind: 'state', regionLayout: 'stacked' },
        { id: 'active', kind: 'region', parent: 'job' },
        { id: 'stored', kind: 'region', parent: 'job' },
        { id: 'vault', kind: 'group', descriptionShape: 'storage', parent: 'active' },
        { id: 'current', kind: 'state', parent: 'vault' },
      ],
    };
    const { layout, svg } = await render(model, { renderer });
    assert.match(svg, /data-description-storage="true"/);
    assert.equal(layout.separators.length, 1);
    const [, active, , vault, current] = layout.nodes;
    insideOval(vault, current);
    assert.ok(vault.y + vault.height < active.y + active.height);
  });
}
