import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/deployment.json', import.meta.url), 'utf8'));

test('Deployment builders and JSON share the placement and relationship model', () => {
  const built = diagram('deployment', { title: input.title }).device('Edge', 'Edge computer')
    .within('Edge', scope => scope.node('execution-environment', 'Runtime', 'JavaScript runtime'))
    .within('Runtime', scope => scope.artifact('Service', 'tracking.tgz'))
    .within('Service', scope => scope.artifact('Manifest', 'manifest.json'))
    .device('Store', 'Tracking store').artifact('Migration', 'schema.sql')
    .connect('Edge', 'Store', undefined, { label: 'secure channel' }).depend('Migration', 'Store', { label: '«deploy»' }).build();
  assert.deepEqual(built, parseModel(input));
});

test('Deployment diagrams reject a part box from Composite Structure', () => {
  const result = validateModel({ type: 'deployment', nodes: [{ id: 'Work', kind: 'part' }] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['notation', 'nodes.0.kind']]);
});

for (const renderer of rendererNames) test(`nested Deployment silhouettes and endpoints keep their roles in ${renderer}`, async () => {
  const { svg, layout } = await render(input, { renderer });
  assert.equal((svg.match(/data-deployment-node="true"/g) ?? []).length, 3);
  assert.equal((svg.match(/data-artifact-icon="true"/g) ?? []).length, 3);
  const [host, environment, artifact, member] = layout.nodes;
  assert.deepEqual(host.header.map(line => line.text), ['«device»', 'Edge computer']);
  assert.deepEqual(environment.header.map(line => line.text), ['«executionEnvironment»', 'JavaScript runtime']);
  assert.deepEqual(artifact.header.map(line => line.text), ['«artifact»', 'tracking.tgz']);
  for (const [outside, inside] of [[host, environment], [environment, artifact], [artifact, member]]) {
    assert.equal(inside.node.parent, outside.node.id);
    assert.ok(inside.y >= outside.y + outside.headerHeight);
    assert.ok(inside.x + inside.width < outside.x + outside.width - 10);
    assert.ok(inside.y + inside.height < outside.y + outside.height);
  }
  assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to, edge.kind]), [
    ['Edge', 'Store', 'association'], ['Migration', 'Store', 'dependency'],
  ]);
});

test('Device ports occupy the requested face and preserve the communication path', async () => {
  const model = diagram('deployment').device('Client', 'Client', { ports: [{ id: 'out' }] })
    .device('Server', 'Server', { ports: [{ id: 'in', side: 'west' }] }).associate('Client.out', 'Server.in').build();
  const { layout } = await render(model);
  const [client, server] = layout.nodes;
  assert.equal(client.ports[0].x + 5, client.x + client.width);
  assert.equal(server.ports[0].x + 5, server.x);
  assert.equal(layout.edges[0].edge.to, 'Server.in');
});
