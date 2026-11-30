import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-qualified-namespace-references.ink', import.meta.url), 'utf8');

test('dotted and root-relative endpoints select the declared node paths', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  const receiving = names.find(['Receiving', 'Queue'])[0];
  const dispatch = names.find(['Dispatch', 'Queue'])[0];
  const [edge] = result.input.edges;
  assert.deepEqual([edge.from, edge.to, edge.kind, edge.label],
    [receiving.id, dispatch.id, 'directed-association', 'transfer']);
  assert.deepEqual(result.sourceMap['edges.0.from'], { line: 9, column: 1 });
  assert.deepEqual(result.sourceMap['edges.0.to'], { line: 9, column: 21 });
});

test('relative endpoint names begin within the enclosing Package', () => {
  const input = 'namespace Region {\nnamespace Left {\nclass Parcel\n}\nnamespace Right {\nclass Parcel\n}\nLeft.Parcel ..> Right.Parcel\n}';
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  const [edge] = result.input.edges;
  assert.equal(edge.from, names.find(['Region', 'Left', 'Parcel'])[0].id);
  assert.equal(edge.to, names.find(['Region', 'Right', 'Parcel'])[0].id);
  assert.equal(edge.kind, 'dependency');
});

for (const renderer of rendererNames) {
  test(renderer + ' retains direction and both scoped labels through layout', async () => {
    const { svg, layout } = await render(source, { renderer });
    const [arrival] = layout.edges;
    assert.equal(arrival.edge.from, 'Queue');
    assert.equal(arrival.edge.to, '_text_element_1');
    assert.ok(svg.includes('Inbound queue') && svg.includes('Outbound queue'));
    assert.ok(svg.includes('transfer'));
  });
}
