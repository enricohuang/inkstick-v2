import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/anonymous-class-interfaces.ink', import.meta.url), 'utf8');

test('an anonymous stem keeps semantic direction and allocates one Interface per occurrence', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const interfaces = result.input.nodes.filter(node => node.kind === 'interface');
  assert.deepEqual(interfaces.map(node => [node.id, node.parent, node.label, node.interfaceNotation]), [
    ['_text_interface_1', 'North', 'Reader', 'circle'],
    ['_text_interface_2', 'North', 'Receipt', 'circle'],
  ]);
  assert.deepEqual(result.input.edges.map(edge => [edge.from, edge.to, edge.kind, edge.layout.direction]), [
    ['Gate', '_text_interface_1', 'realization', 'up'],
    ['Gate', '_text_interface_2', 'realization', 'right'],
  ]);
  assert.deepEqual(result.sourceMap['nodes.2.interfaceNotation'], { line: 5, column: 10 });
  assert.deepEqual(result.sourceMap['edges.1.from'], { line: 6, column: 3 });
});

test('quoted names, repeated captions and user-owned IDs retain independent identity', () => {
  const diagram = parseText('class "Sorting desk"\n"Read parcel" ()- "Sorting desk"\n' +
    '"Sorting desk" --.() "Read parcel"\nclass _text_interface_2');
  const circles = diagram.nodes.filter(node => node.interfaceNotation === 'circle');
  assert.deepEqual(circles.map(node => [node.id, node.label]), [
    ['_text_interface_3', '"Read parcel"'], ['_text_interface_4', '"Read parcel"'],
  ]);
  assert.deepEqual(diagram.edges.map(edge => edge.from), ['_text_element_1', '_text_element_1']);
  assert.deepEqual(diagram.edges[1].layout, { direction: 'down', priority: 'normal', length: 3 });
});

test('earlier whole references may own a stem and later declarations stay located failures', () => {
  const existing = compileText('class Consolidator\nConsolidator -- Gate\nReader ().- Gate : scan >');
  assert.ok(existing.ok);
  assert.equal(existing.input.edges[1].from, 'Gate');
  assert.equal(existing.input.edges[1].label, 'scan >');
  assert.equal(existing.input.edges[1].labelDirection, undefined);
  const forward = compileText('Reader ()- Gate\nclass Gate');
  assert.ok(!forward.ok);
  assert.deepEqual(forward.diagnostics[0].location, { line: 1, column: 12 });
  const pure = compileText('diagram component\ncomponent Gate\nReader ()- Gate');
  assert.ok(!pure.ok);
  assert.equal(pure.diagnostics[0].code, 'text-unsupported');
});

test('both drawing styles show unheaded realization stems and replay the canonical model', async () => {
  const model = parseText(example);
  for (const renderer of rendererNames) {
    const source = await render(example, { renderer });
    const canonical = await render(model, { renderer });
    assert.equal(source.svg, canonical.svg);
    assert.equal((source.svg.match(/data-kind="realization" data-source-marker="none" data-target-marker="none"/g) ?? []).length, 2);
    assert.match(source.svg, />Reader</);
    assert.match(source.svg, />Receipt</);
  }
});
