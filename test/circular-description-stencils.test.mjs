import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { descriptionShapeDefinitions, diagram, exportXmi, layoutGraph, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/circular-description-stencils.json', import.meta.url), 'utf8'));

test('Circle and Interface share a silhouette and preserve their declared UML roles', () => {
  const model = diagram('deployment').description('circle', 'ready').description('interface', 'archive').build();
  assert.deepEqual(model.nodes.map(node => node.kind), ['group', 'provided-interface']);
  assert.equal(descriptionShapeDefinitions.circle.externalLabel, true);
  const report = exportXmi(example);
  assert.equal((report.xml.match(/xmi:type="uml:Interface"/g) ?? []).length, 1);
  assert.equal(report.relationshipCount, 0);
  const occupied = validateModel({ type: 'deployment', nodes: [
    { id: 'marker', kind: 'group', descriptionShape: 'circle', container: true },
  ] });
  assert.deepEqual(occupied.diagnostics.map(({ code, path }) => [code, path]),
    [['container-owner', 'nodes.0.container']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} approaches a circular stencil from its side below a caption`, async () => {
    for (const shape of ['circle', 'interface']) {
      const model = diagram('deployment').description(shape, 'archive', 'Message archive')
        .artifact('record', 'Shipment manifest')
        .viewConnect('archive', 'record', { navigation: 'target', layout: { direction: 'down' } }).build();
      const { nodes, edges } = await layoutGraph(model, { renderer });
      const [archive] = nodes, [tip, next] = edges[0].points;
      assert.equal(tip.y, archive.y + 16);
      assert.ok(Math.abs(Math.abs(tip.x - archive.x - archive.width / 2) - 16) < 0.001);
      assert.equal(tip.y, next.y);
      assert.equal(archive.descriptionTop, 48);
    }
  });

  test(`${renderer} places the measured caption and prose below both balls`, async () => {
    const { svg, layout } = await render(example, { renderer });
    assert.match(svg, /data-description-shape="circle"/);
    assert.match(svg, /data-description-shape="interface"/);
    assert.match(svg, /data-frame-pattern="dots"/);
    assert.match(svg, /text-anchor="middle"[^>]*>Store the approved receipt/);
    assert.ok(layout.nodes[1].height > layout.nodes[0].height);
  });
}
