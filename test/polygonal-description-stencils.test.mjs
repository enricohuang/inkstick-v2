import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, layoutGraph, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/polygonal-description-stencils.json', import.meta.url), 'utf8'));

test('the structural Node shape preserves the explicitly selected Deployment metaclass', () => {
  const model = diagram('deployment').description('node', 'archive').build();
  assert.equal(model.nodes[0].kind, 'device');
  const packet = exportXmi(example);
  assert.match(packet.xml, /xmi:type="uml:Device"/);
  assert.match(packet.xml, /xmi:type="uml:ExecutionEnvironment"/);
  assert.equal(packet.relationshipCount, 0);
  const process = validateModel({ type: 'activity', nodes: [{ id: 'report', kind: 'action', descriptionShape: 'action' }] });
  assert.ok(process.diagnostics.some(row => row.code === 'description-shape-owner'));
});

for (const renderer of rendererNames) {
  test(`${renderer} receives an orthogonal link on the inward Process face`, async () => {
    for (const [shape, offset] of [['action', 0], ['process', 20], ['hexagon', 0], ['node', 0]]) {
      const model = diagram('deployment').description(shape, 'report', 'Receipt review').artifact('form')
        .viewConnect('report', 'form', { navigation: 'target', layout: { direction: 'left' } }).build();
      const layout = await layoutGraph(model, { renderer });
      const [tip, next] = layout.edges[0].points;
      assert.ok(Math.abs(tip.x - layout.nodes[0].x - offset) < 0.001, shape);
      assert.equal(tip.y, next.y);
    }
  });

  test(`${renderer} fits prose and nested Deployment identities inside the measured faces`, async () => {
    const { svg, layout } = await render(example, { renderer });
    for (const shape of ['action', 'process', 'hexagon', 'node'])
      assert.ok(svg.includes(`data-description-shape="${shape}"`));
    assert.match(svg, /data-description-node-faces="true"/);
    assert.match(svg, /Save the comparison record/);
    const archive = layout.nodes[3], register = layout.nodes[4];
    assert.ok(register.y >= archive.y + archive.headerHeight + 20);
  });
}
