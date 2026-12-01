import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, exportXmi, extractDiagramMetadata, inkstickXmiNamespace,
  modernXmiNamespace, render, rendererNames, validateModel,
} from '@inkstick/core';

const handoff = JSON.parse(await readFile(new URL('../examples/canonical-boundary-ports.json', import.meta.url), 'utf8'));
const diagnostics = model => validateModel(model).diagnostics.map(({ code, path }) => [code, path]);

test('a builder retains presentation endpoint identity in UML 1.4 and both renderers', async () => {
  const input = diagram('deployment', { umlVersion: '1.4', title: handoff.title })
    .component('Desk', 'Intake desk')
    .description('rectangle', 'Review', 'Review area', { ports: handoff.nodes[1].ports })
    .viewConnect('Desk', 'Review.inbox', {
      id: 'handoff', navigation: 'target', label: 'Send inspection sheet',
    }).build();
  assert.deepEqual(diagnostics(input), []);
  for (const renderer of rendererNames) {
    const result = await render(input, { renderer, metadata: true });
    const [route] = result.layout.edges;
    assert.deepEqual([route.edge.from, route.edge.to, route.edge.kind], ['Desk', 'Review.inbox', 'view-connection']);
    const doc = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const [anchor] = Array.from(doc.getElementsByTagName('g'))
      .filter(group => group.getAttribute('data-port-owner') === 'Review');
    assert.equal(anchor.getAttribute('data-port'), 'inbox');
    assert.equal(anchor.getElementsByTagName('text').item(0).textContent, 'Inspection inbox');
    const { model } = extractDiagramMetadata(result.svg);
    assert.equal(model.nodes[1].ports[0].notation, 'boundary');
    assert.equal(model.edges[0].to, 'Review.inbox');
  }
});

test('anchor ownership and endpoint allowances are checked independently', () => {
  const input = structuredClone(handoff);
  input.edges[0].kind = 'dependency';
  assert.deepEqual(diagnostics(input), [['boundary-port-relationship', 'edges.0.to']]);
  input.edges[0].to = 'Review.unknown';
  assert.deepEqual(diagnostics(input), [['unknown-port', 'edges.0.to']]);
  input.edges = [];
  input.nodes[1].kind = 'database';
  delete input.nodes[1].descriptionShape;
  assert.deepEqual(diagnostics(input), [['invalid-boundary-port-owner', 'nodes.1.ports.0.notation']]);
  input.nodes[1].kind = 'component';
  input.umlVersion = '1.5';
  delete input.nodes[1].ports[0].notation;
  assert.deepEqual(diagnostics(input), [['uml-version-feature', 'nodes.1.ports']]);
});

test('drawing XMI keeps the visual connection and anchor in canonical metadata', () => {
  const input = { ...handoff, nodes: [handoff.nodes[0], { ...handoff.nodes[1], kind: 'package', descriptionShape: undefined }] };
  for (const [umlVersion, dialect] of [['2.5.1', 'standard'], ['1.4', 'argo']]) {
    const result = exportXmi({ ...input, umlVersion }, { metadata: true, dialect });
    const doc = new DOMParser().parseFromString(result.xml, 'application/xml');
    assert.equal(result.relationshipCount, 0);
    const elements = Array.from(doc.getElementsByTagName('*'));
    assert.equal(elements.filter(node => node.localName === 'Port' ||
      node.getAttributeNS(modernXmiNamespace, 'type') === 'uml:Port').length, 0);
    const payload = doc.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata').item(0);
    const model = JSON.parse(payload.getAttribute('model'));
    assert.deepEqual(model.nodes[1].ports, handoff.nodes[1].ports);
    assert.deepEqual(model.edges[0], result.model.edges[0]);
    assert.equal(model.umlVersion, umlVersion);
  }
});
