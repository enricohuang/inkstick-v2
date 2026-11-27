import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, parseText, render, rendererNames, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/deployment-bindings.json', import.meta.url), 'utf8'));

test('Deployment and Manifestation drafts normalize defaults through the shared model', () => {
  const built = diagram('deployment', { title: fixture.title })
    .artifact('Bundle', 'tracking.tgz').node('execution-environment', 'Runtime', 'Edge runtime')
    .component('Service', 'Tracking service').deploy('Bundle', 'Runtime').implementArtifact('Bundle', 'Service').build();
  assert.deepEqual(built, parseModel(fixture));
  assert.deepEqual(built.edges.map(edge => [edge.implementationBinding.kind, edge.label]), [
    ['deployment', '«deploy»'], ['implementation', '«manifest»'],
  ]);
  assert.ok(fixture.edges.every(edge => edge.label === undefined));
});

test('alternate captions and placement leave modern binding identities unchanged', () => {
  const source = structuredClone(fixture);
  source.nodes[0].parent = 'Runtime';
  source.edges[1].label = '';
  const model = parseModel(source);
  assert.equal(model.edges.length, 2);
  assert.equal(model.edges[1].label, '');
  assert.equal(model.nodes[0].parent, 'Runtime');
  const compact = parseText('artifact Bundle\nnode Runtime\nBundle ..> Runtime : <<deploy>>');
  assert.equal(compact.edges[0].label, '«deploy»');
  assert.equal(compact.edges[0].implementationBinding, undefined);
});

test('a deployment rejects non-Artifact sources and destinations without Node roles', () => {
  const result = validateModel({ ...fixture, edges: [
    { from: 'Service', to: 'Bundle', kind: 'dependency', implementationBinding: { kind: 'deployment' } },
  ] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['deployment-unit', 'edges.0.from'], ['deployment-location', 'edges.0.to'],
  ]);
});

test('port endpoints and residence visibility are unavailable to a modern deployment binding', () => {
  const source = structuredClone(fixture);
  source.nodes[1].ports = [{ id: 'input' }];
  source.edges[0].to = 'Runtime.input';
  source.edges[0].implementationBinding.visibility = 'private';
  const result = validateModel(source);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['implementation-binding-endpoint', 'edges.0.to'], ['implementation-binding-visibility', 'edges.0.implementationBinding.visibility'],
  ]);
});

for (const renderer of rendererNames) test(`binding captions preserve semantic endpoints in ${renderer}`, async () => {
  const { svg, layout } = await render(fixture, { renderer });
  assert.match(svg, />«deploy»<\/text>/);
  assert.match(svg, />«manifest»<\/text>/);
  assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Bundle', 'Runtime'], ['Bundle', 'Service']]);
});
