import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, layoutGraph, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/folded-description-stencils.json', import.meta.url), 'utf8'));

test('folded stencils preserve Package identity and keep File and Folder graphical', () => {
  const built = diagram('package').description('file', 'copy').description('folder', 'tray').description('package', 'archive').build();
  assert.deepEqual(built.nodes.map(node => node.kind), ['group', 'group', 'package']);
  const packet = exportXmi(example);
  assert.equal(packet.packageCount, 2);
  assert.equal(packet.relationshipCount, 0);
  assert.deepEqual(packet.model.nodes.map(node => [node.kind, node.descriptionShape]), [
    ['group', 'file'], ['group', 'folder'], ['package', 'package'], ['package', undefined],
  ]);
  const incompatible = validateModel({ type: 'class', nodes: [{ id: 'copy', kind: 'class', descriptionShape: 'file' }] });
  assert.deepEqual(incompatible.diagnostics.map(diagnostic => [diagnostic.code, diagnostic.path]),
    [['description-shape-owner', 'nodes.0.descriptionShape']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} attaches the route to the visible north face of each folded shape`, async () => {
    for (const [shape, depth] of [['file', 0], ['folder', 20], ['package', 20]]) {
      const graph = diagram('package').description(shape, 'shelf', 'Delivery docket').package('office', 'Delivery office')
        .viewConnect('shelf', 'office', { navigation: 'target', layout: { direction: 'up' } }).build();
      const layout = await layoutGraph(graph, { renderer });
      const shelf = layout.nodes[0], [tip, next] = layout.edges[0].points;
      assert.equal(tip.y - shelf.y, depth, shape);
      assert.equal(tip.x, next.x, shape);
      assert.ok(tip.x > shelf.x && tip.x < shelf.x + shelf.width, shape);
      assert.deepEqual([layout.edges[0].edge.from, layout.edges[0].edge.to], ['shelf', 'office']);
    }
  });

  test(`${renderer} draws both tab shoulders and a file crease around measured captions`, async () => {
    const { svg, layout } = await render(parseModel(example), { renderer });
    for (const shape of ['file', 'folder', 'package']) assert.ok(svg.includes(`data-description-fold="${shape}"`));
    assert.match(svg, /fill="#b9dfcc"/);
    assert.match(svg, /Approved receipts/);
    const archive = layout.nodes[2], receipt = layout.nodes[3];
    assert.ok(receipt.y >= archive.y + archive.headerHeight + 20);
  });
}
