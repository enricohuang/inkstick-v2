import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseText, render, rendererNames, validate } from '@inkstick/core';

const source = await readFile(new URL('../examples/object-association-junction.ink', import.meta.url), 'utf8');

test('Object diamond declarations retain family, alias, caption and link order', async () => {
  const model = parseText(source);
  assert.equal(model.type, 'object');
  const hub = model.nodes.find(node => node.id === 'Handoff');
  assert.equal(hub.label, 'Dock handoff');
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.kind]),
    ['Crate', 'Bay', 'Vehicle'].map(id => [id, 'Handoff', 'link']));
  for (const renderer of rendererNames) {
    const nodes = model.nodes.map(node => node === hub ? { ...node, compactLabel: true } : node);
    const { svg } = await render({ ...model, nodes }, { renderer });
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const groups = Array.from(xml.getElementsByTagName('g'));
    const node = groups.find(group => group.getAttribute('data-node') === 'Handoff');
    assert.equal(node.getAttribute('data-kind'), 'association');
    assert.equal(node.getElementsByTagName('text')[0].textContent, 'Dock handoff');
    assert.ok(node.getElementsByTagName('path').length > 0);
    assert.equal(groups.filter(element => element.hasAttribute('data-edge')).length, 3);
  }
});

test('Object junction shorthand and the builder share canonical nodes and unknown endpoints still fail', () => {
  const authored = parseText('diagram object\nobject Crate\n<> Handoff\nCrate -- Handoff');
  const built = diagram('object').object('Crate').classifierSymbol('diamond', 'Handoff').connect('Crate', 'Handoff', 'link').build();
  assert.deepEqual(authored.nodes.map(node => [node.kind, node.id, node.classifierSymbol]),
    built.nodes.map(node => [node.kind, node.id, node.classifierSymbol]));
  assert.equal(built.edges[0].to, 'Handoff');
  const result = validate({ ...built, edges: [{ ...built.edges[0], from: 'Missing' }] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(row => row.code), ['unknown-endpoint']);
  assert.equal(parseText('diamond Handoff').type, 'class');
});
