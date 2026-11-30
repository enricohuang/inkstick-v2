import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-qualified-classifiers.ink', import.meta.url), 'utf8');

test('dotted declarations share implicit packages and keep captions, origins and member bodies', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  const manifest = names.find(['Harbor', 'Receiving', 'Manifest'])[0];
  const gate = names.find(['Harbor', 'Dispatch', 'Gate'])[0];
  assert.equal(manifest.label, 'Manifest desk');
  assert.deepEqual(manifest.attributes, [{ name: 'reference', visibility: 'public', type: 'String' }]);
  assert.equal(gate.kind, 'interface');
  assert.equal(result.input.nodes.filter(node => node.kind === 'package').length, 3);
  assert.deepEqual(result.sourceMap['nodes.2.label'], { line: 3, column: 7 });
  assert.deepEqual(result.sourceMap['nodes.2.qualifiedName'], { line: 3, column: 26 });
  assert.deepEqual(result.input.edges.map(({ from, to, kind }) => [from, to, kind]),
    [[manifest.id, gate.id, 'dependency']]);
});

test('root-relative paths restore the lexical scope before the following declaration', () => {
  const input = 'namespace Outer {\nclass .Root.Item\nclass Local\n}\nclass Next';
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  assert.equal(names.find(['Root', 'Item'])[0].parent, 'Root');
  assert.equal(names.find(['Outer', 'Local'])[0].parent, 'Outer');
  assert.equal(names.find(['Next'])[0].parent, undefined);
});

for (const renderer of rendererNames) {
  test(renderer + ' draws the qualified package layout and its dependency', async () => {
    const { svg, layout } = await render(source, { renderer });
    assert.ok(svg.includes('Manifest desk'));
    assert.ok(svg.includes('reference'));
    assert.ok(svg.includes('route'));
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.kind, edge.from, edge.to]), [['dependency', 'Manifest', 'Gate']]);
  });
}
