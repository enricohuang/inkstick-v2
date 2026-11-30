import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, DiagramError, exportXmi, parseModel, render, xmiIdentity } from '@inkstick/core';
import { DOMParser } from '@xmldom/xmldom';

test('implement builds the typed edge independently of layout and generic realization', async () => {
  const model = diagram('class')
    .class('Archive').interface('Repository').class('Specification')
    .implement('Archive', 'Repository', { id: 'contract', realizationType: 'generic', layout: { direction: 'left' } })
    .realize('Archive', 'Specification').build();
  assert.deepEqual(parseModel(model), model);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.kind, edge.realizationType]), [
    ['Archive', 'Repository', 'realization', 'interface'],
    ['Archive', 'Specification', 'realization', undefined],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(model, { renderer });
    assert.match(svg, /data-edge="contract" data-kind="realization" data-source-marker="none" data-target-marker="triangle"/);
  }
});

test('drawing XMI leaves the typed realization owned by its implementing classifier', () => {
  const graph = diagram('component').component('Archive').interface('Repository').implement('Archive', 'Repository');
  const doc = new DOMParser().parseFromString(exportXmi(graph).xml, 'application/xml');
  const edge = Array.from(doc.getElementsByTagName('interfaceRealization'))[0];
  assert.equal(edge.getAttribute('contract'), xmiIdentity('node', 'Repository'));
  assert.equal(edge.parentNode.getAttribute('xmi:id'), xmiIdentity('node', 'Archive'));
});

test('typed realization rejects a non-Interface supplier and a non-BehavioredClassifier client', () => {
  const invalidSupplier = diagram('class').class('Archive').class('Repository').implement('Archive', 'Repository');
  const invalidClient = diagram('class').node('datatype', 'Archive').interface('Repository').implement('Archive', 'Repository');
  assert.throws(() => invalidSupplier.build(), error => error instanceof DiagramError
    && error.diagnostics.some(diagnostic => diagnostic.code === 'interface-realization' && diagnostic.path === 'edges.0.to'));
  assert.throws(() => invalidClient.build(), error => error instanceof DiagramError
    && error.diagnostics.some(diagnostic => diagnostic.code === 'interface-realization-source' && diagnostic.path === 'edges.0.from'));
});
