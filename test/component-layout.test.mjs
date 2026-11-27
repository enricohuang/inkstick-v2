import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/component.json', import.meta.url), 'utf8'));

test('Component builder preserves containment and canonical relationship roles', () => {
  const result = diagram('component').component('Server').within('Server', scope => scope.component('Worker'))
    .artifact('Contract').depend('Worker', 'Contract').build();
  assert.deepEqual(result.nodes.map(({ id, kind, parent }) => [id, kind, parent]), [
    ['Server', 'component', undefined], ['Worker', 'component', 'Server'], ['Contract', 'artifact', undefined],
  ]);
  assert.equal(result.edges[0].from, 'Worker');
  assert.equal(result.edges[0].to, 'Contract');
});

test('provided interfaces cannot become visual containers', () => {
  const result = validateModel({ ...input, nodes: [{ id: 'Contract', kind: 'provided-interface' }, { id: 'Server', kind: 'component', parent: 'Contract' }], edges: [] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['invalid-parent', 'nodes.1.parent']]);
});

for (const renderer of rendererNames) test(`Component views preserve measured containment and route identity in ${renderer}`, async () => {
  const { layout, svg } = await render(input, { renderer });
  const [server, worker] = layout.nodes;
  assert.ok(worker.x >= server.x + 18 && worker.x + worker.width <= server.x + server.width);
  assert.ok(worker.y >= server.y + server.headerHeight && worker.y + worker.height <= server.y + server.height);
  assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Picker', 'Queue'], ['Queue', 'Contract']]);
  assert.equal((svg.match(/data-component-tab="true"/g) ?? []).length, 2);
  assert.equal((svg.match(/data-component-icon="true"/g) ?? []).length, 1);
  assert.ok(svg.includes('data-component-style="rectangle"'));
  assert.ok(svg.includes('data-artifact-icon="true"'));
  const aimed = await render({
    type: 'component',
    nodes: [{ id: 'Client', kind: 'component' }, { id: 'Server', kind: 'component', style: { componentStyle: 'uml1' } }],
    edges: [{ from: 'Client', to: 'Server', kind: 'dependency', layout: { direction: 'right' } }],
  }, { renderer });
  const target = aimed.layout.nodes[1];
  assert.equal(aimed.layout.edges[0].points.at(-1).x, target.x + 18);
});
