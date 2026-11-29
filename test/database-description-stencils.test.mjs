import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, layoutGraph, render, rendererNames, validateModel } from '@inkstick/core';

const deployment = JSON.parse(await readFile(new URL('../examples/database-description-stencils.json', import.meta.url), 'utf8'));
const flowchart = JSON.parse(await readFile(new URL('../examples/flowchart-database.json', import.meta.url), 'utf8'));

test('the database symbol is passive in structural XMI and preserves grouping', () => {
  const built = diagram('deployment').description('database', 'store', 'Receipt archive').build();
  assert.equal(built.nodes[0].kind, 'group');
  const packet = exportXmi(deployment);
  assert.equal(packet.packageCount, 1);
  assert.equal(packet.relationshipCount, 0);
  assert.equal(packet.model.nodes[1].parent, 'archive');
  const incompatible = validateModel({ type: 'deployment', nodes: [{ id: 'store', kind: 'database', descriptionShape: 'database' }] });
  assert.deepEqual(incompatible.diagnostics.map(({ code, path }) => [code, path]),
    [['description-shape-owner', 'nodes.0.descriptionShape']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} measures both database forms and attaches the description route to its cap`, async () => {
    const model = diagram('deployment').description('database', 'store', 'Receipt archive')
      .node('database', 'audit', 'Audit').viewConnect('store', 'audit', { navigation: 'target', layout: { direction: 'up' } }).build();
    const { nodes, edges } = await layoutGraph(model, { renderer });
    assert.equal(nodes[0].headerHeight - nodes[1].headerHeight, 32);
    assert.equal(nodes[0].height - nodes[1].height, 26);
    assert.equal(edges[0].points[0].y, nodes[0].y);
  });

  test(`${renderer} renders a database in a Deployment scope and a Flowchart`, async () => {
    const structural = await render(deployment, { renderer });
    assert.equal((structural.svg.match(/data-database-cap="true"/g) ?? []).length, 2);
    assert.match(structural.svg, /Keep the signed batch/);
    assert.match(structural.svg, /#dfebd7/);
    const process = await render(flowchart, { renderer });
    assert.match(process.svg, /data-database-cap="true"/);
    assert.deepEqual(process.layout.edges.map(({ edge }) => edge.kind), ['control-flow', 'control-flow']);
    const annotated = diagram('deployment').node('database', 'stored', 'Index', {
      attributes: ['Receipt identifiers'], operations: ['unsupported()'],
    }).build();
    const { svg, layout } = await render(annotated, { renderer });
    assert.match(svg, /Receipt identifiers/);
    assert.equal(layout.nodes[0].compartments.length, 1);
    assert.equal(layout.nodes[0].height, 112);
  });
}
