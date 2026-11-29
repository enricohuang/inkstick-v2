import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, layoutGraph, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/package-description-stencils.json', import.meta.url), 'utf8'));

test('description stencils keep their model role independently of the icon', () => {
  const graph = parseModel(fixture);
  assert.deepEqual(graph.nodes.map(({ kind, descriptionShape }) => [kind, descriptionShape]), [
    ['group', 'artifact'], ['package', undefined], ['group', 'component'],
  ]);
  const packet = exportXmi(graph);
  assert.equal(packet.packageCount, 1);
  assert.equal(packet.relationshipCount, 0);
  assert.doesNotMatch(packet.xml, /xmi:type="uml:(Artifact|Component)"/);
  assert.deepEqual(packet.model, graph);
});

test('description builder uses the typed role in the matching diagram family', () => {
  for (const [type, shape, metaclass] of [['component', 'component', 'Component'], ['deployment', 'artifact', 'Artifact']]) {
    const graph = diagram(type).description(shape, 'record', 'Maintenance record').build();
    assert.deepEqual(graph.nodes[0], parseModel({ type, nodes: [{
      id: 'record', kind: shape, label: 'Maintenance record', descriptionShape: shape,
    }] }).nodes[0]);
    assert.match(exportXmi(graph).xml, new RegExp(`xmi:type="uml:${metaclass}"`));
  }
});

test('structural stencils enforce the owning role and leave member syntax to classifiers', () => {
  const validate = (type, node) => validateModel({ type, nodes: [node] }).diagnostics.map(row => [row.code, row.path]);
  const node = { id: 'control', kind: 'group', descriptionShape: 'component' };
  for (const type of ['class', 'object', 'package', 'component', 'deployment', 'use-case', 'state', 'profile', 'composite-structure', 'communication']) {
    assert.deepEqual(validate(type, node), [], type);
  }
  assert.deepEqual(validate('activity', node), [['description-shape-owner', 'nodes.0.descriptionShape']]);
  assert.deepEqual(validate('class', { ...node, kind: 'class' }), [['description-shape-owner', 'nodes.0.descriptionShape']]);
  assert.deepEqual(validate('package', { ...node, body: ['contents'] }), [['description-members', 'nodes.0']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} reserves the icon header and lays out a nested Package below it`, async () => {
    const graph = parseModel(fixture);
    const layout = await layoutGraph(graph, { renderer });
    const [receiving, returns, sorting] = layout.nodes;
    assert.equal(receiving.headerHeight, 106);
    assert.ok(returns.y >= receiving.y + receiving.headerHeight + 20);
    assert.ok(returns.x >= receiving.x && returns.x + returns.width <= receiving.x + receiving.width);
    assert.equal(sorting.headerHeight, 80);
    assert.equal(sorting.height, 130);
    const { svg } = await render(graph, { renderer });
    assert.match(svg, /data-description-shape="artifact"/);
    assert.match(svg, /data-artifact-icon="true"/);
    assert.match(svg, /data-description-shape="component"/);
    assert.match(svg, /data-component-icon="true"/);
    assert.match(svg, /transfer slip/);
  });
}
