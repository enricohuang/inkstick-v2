import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-implicit-qualified-endpoints.ink', import.meta.url), 'utf8');

test('a qualified link first creates its model nodes and later declarations refine those identities', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const index = new NodeNameIndex(result.input.nodes);
  const registry = index.find(['Harbor', 'Registry'])[0];
  const port = index.find(['Harbor', 'Port'])[0];
  assert.equal(registry.kind, 'class');
  assert.equal(port.kind, 'interface');
  assert.deepEqual(registry.attributes, [{ name: 'reference', visibility: 'public', type: 'String' }]);
  assert.deepEqual(result.input.edges.map(({ from, to, kind }) => [from, to, kind]),
    [[registry.id, port.id, 'dependency']]);
  assert.deepEqual(result.sourceMap['nodes.1.qualifiedName'], { line: 4, column: 7 });
  assert.deepEqual(result.sourceMap['edges.0.from'], { line: 3, column: 1 });
});

test('unheaded dotted links select Class while ordinary message arrows preserve flat participant aliases', () => {
  const association = compileText('Harbor.Entry -- Harbor.Exit');
  assert.ok(association.ok, JSON.stringify(association.diagnostics));
  assert.equal(association.input.type, 'class');
  assert.deepEqual(association.input.nodes.map(node => node.id), ['Harbor', 'Entry', 'Exit']);
  const message = compileText('Harbor.Entry --> Harbor.Exit');
  assert.ok(message.ok, JSON.stringify(message.diagnostics));
  assert.equal(message.input.type, 'sequence');
  assert.deepEqual(message.input.participants.map(node => node.label), ['Harbor.Entry', 'Harbor.Exit']);
});

for (const renderer of rendererNames) {
  test(renderer + ' paints the dependency after its endpoints acquire their final declaration kinds', async () => {
    const { svg, layout } = await render(source, { renderer });
    assert.ok(svg.includes('reference') && svg.includes('inspect'));
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to, edge.kind]), [['Registry', 'Port', 'dependency']]);
    assert.equal(layout.nodes.find(({ node }) => node.id === 'Port').node.kind, 'interface');
  });
}
