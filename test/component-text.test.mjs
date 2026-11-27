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

test('the last ComponentStyle before the first component applies to all component views', () => {
  const result = compileText('skinparam componentStyle uml1\nskinparam component {\n  Style Rectangle\n}\ncomponent Router\ncomponent Adapter');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes.map(node => node.style), [{ componentStyle: 'rectangle' }, { componentStyle: 'rectangle' }]);
  assert.deepEqual(result.sourceMap['nodes.1.style.componentStyle'], { line: 3, column: 9 });
  assert.deepEqual(result.diagnostics, []);
});

test('an inferred bracket endpoint freezes the ComponentStyle in source order', () => {
  const result = compileText('skinparam componentStyle UML1\n[Producer] --> [Queue]\n  skinparam componentStyle rectangle\ncomponent Router');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes.map(node => node.style?.componentStyle), ['uml1', 'uml1', 'uml1']);
  assert.deepEqual(result.diagnostics.map(({ code, location, endLocation }) => [code, location, endLocation]), [
    ['text-style-noop', { line: 3, column: 28 }, { line: 3, column: 37 }],
  ]);
});

test('unknown or quoted values select UML2 with a located correction hint', () => {
  for (const value of ['classic', '"uml1"']) {
    const result = validate(`skinparam componentStyle ${value}\ncomponent Router`);
    assert.ok(result.ok);
    assert.equal(result.diagram.nodes[0].style.componentStyle, 'uml2');
    assert.deepEqual(result.diagnostics[0].location, { line: 1, column: 26 });
    assert.match(result.diagnostics[0].hint, /without quotes/);
  }
});

test('a missing style value is malformed in either supported spelling', () => {
  for (const [source, location] of [
    ['skinparam componentStyle\ncomponent Router', { line: 1, column: 1 }],
    ['skinparam component {\n  Style\n}\ncomponent Router', { line: 2, column: 3 }],
  ]) {
    const result = compileText(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, location);
  }
});

test('stereotype-qualified ComponentStyle leaves the default drawing unchanged', () => {
  const result = compileText('skinparam componentStyle<<internal>> uml1\ncomponent Router');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].style, undefined);
  assert.match(result.diagnostics[0].message, /Stereotype-qualified ComponentStyle has no native effect/);
});

test('ComponentStyle without a component reports why it has no effect', () => {
  const result = compileText('skinparam componentStyle Rectangle\nclass Request');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].style, undefined);
  assert.equal(result.diagnostics[0].message, 'ComponentStyle has no component view in this diagram.');
});

test('PlantUML keyword and named circle forms lower to provided interfaces', async () => {
  const source = await readFile(new URL('../examples/component-provided.ink', import.meta.url), 'utf8');
  const model = parseText(source);
  assert.deepEqual(model.nodes.slice(1).map(({ id, kind, label, classifierSymbol }) => [id, kind, label, classifierSymbol]), [
    ['Access', 'provided-interface', 'Invoice access', undefined], ['Ledger', 'provided-interface', 'Ledger events', 'circle'],
  ]);
  assert.deepEqual(model.edges.map(({ kind, to }) => [kind, to]), [['connector', 'Access'], ['dependency', 'Ledger']]);
  assert.equal(((await render(model)).svg.match(/data-interface-symbol="provided"/g) ?? []).length, 2);
});

test('a standalone quoted circle keeps its logical source name and location', () => {
  const result = compileText('  () "Invoice access"');
  assert.ok(result.ok);
  assert.equal(result.input.type, 'class');
  const [node] = result.input.nodes;
  assert.equal(node.id, '_text_element_1');
  assert.equal(node.interfaceNotation, 'circle');
  assert.deepEqual(node.qualifiedName, ['Invoice access']);
  assert.deepEqual(result.sourceMap['nodes.0.classifierSymbol'], { line: 1, column: 3 });
  assert.deepEqual(result.sourceMap['nodes.0.label'], { line: 1, column: 6 });
});

test('a named Class circle keeps the written realization arrowhead', async () => {
  const model = parseText('class Invoice\n() Contract\nInvoice ..|> Contract');
  const result = await render(model);
  assert.equal(model.nodes[1].kind, 'interface');
  assert.equal(model.edges[0].kind, 'realization');
  assert.match(result.svg, /data-kind="realization" data-source-marker="none" data-target-marker="triangle"/);
});

test('Component member compartments report a located unsupported contract', () => {
  const result = compileText('diagram component\ncomponent Invoice\n  interface Contract {\n  + request()\n}');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 3 });
  assert.equal(result.diagnostics[0].hint, 'Use a class interface view for contract members.');
});
