import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, edgeNotation, parseText, render, validate } from '@inkstick/core';

const sample = await readFile(new URL('../examples/component.ink', import.meta.url), 'utf8');

test('Component namespaces and aliases preserve canonical endpoint identity', () => {
  const model = parseText(sample);
  assert.equal(model.type, 'component');
  assert.deepEqual(model.nodes.map(({ id, kind, parent }) => [id, kind, parent]), [
    ['Fulfillment', 'component', undefined], ['Picker', 'component', 'Fulfillment'],
    ['Queue', 'component', undefined], ['Contract', 'artifact', undefined],
  ]);
  assert.deepEqual(model.nodes[1].qualifiedName, ['Fulfillment', 'Picker']);
  assert.equal(model.nodes[2].label, 'Work queue');
  assert.deepEqual(model.edges.map(({ from, to, kind }) => [from, to, kind]), [
    ['Picker', 'Queue', 'dependency'], ['Queue', 'Contract', 'dependency'],
  ]);
});

test('Component text keeps shaft appearance independent of dependency and connector roles', async () => {
  const model = parseText('component Client\ncomponent Bus\nClient - Bus\nClient .. Bus\nClient <-- Bus\nClient ..> Bus');
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.kind, edgeNotation(edge).dashed]), [
    ['Client', 'Bus', 'connector', false], ['Client', 'Bus', 'connector', true],
    ['Bus', 'Client', 'dependency', false], ['Client', 'Bus', 'dependency', true],
  ]);
  assert.deepEqual((await render(model)).layout.edges.map(({ edge }) => edge.kind), model.edges.map(edge => edge.kind));
});

test('Bracket declarations and inferred bracket endpoints use stable display names', () => {
  const model = parseText('[Dispatch queue] as Q\nQ --> [Inventory adapter]');
  const [queue, inferred] = model.nodes;
  assert.equal(queue.label, 'Dispatch queue');
  assert.equal(inferred.id, '_text_element_1');
  assert.equal(inferred.label, 'Inventory adapter');
  assert.deepEqual(inferred.qualifiedName, ['Inventory adapter']);
  assert.equal(model.edges[0].to, inferred.id);
});

test('Component EOF recovery preserves scope and physical offset', () => {
  const result = validate('diagram component\ncomponent Box {\n  component Worker');
  assert.ok(result.ok);
  assert.equal(result.diagram.nodes[1].parent, 'Box');
  assert.equal(result.diagnostics[0].message, 'component block closed implicitly at the end of the diagram.');
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 1 });
});

test('directed Component arrows retain source token locations after reversal', () => {
  const result = compileText('component Left\ncomponent Right\nLeft <-- Right');
  assert.ok(result.ok);
  assert.equal(result.input.edges[0].from, 'Right');
  assert.deepEqual(result.sourceMap['edges.0.from'], { line: 3, column: 10 });
  assert.deepEqual(result.sourceMap['edges.0.to'], { line: 3, column: 1 });
});
