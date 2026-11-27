import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, edgeNotation, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/composite-structure.json', import.meta.url), 'utf8'));

test('Composite Structure builder and JSON preserve roles and use connector by default', () => {
  const actual = diagram('composite-structure', { title: input.title })
    .class('Sorter', 'Sorter', { attributes: [{ name: 'queue', type: 'ParcelQueue' }] })
    .within('Sorter', builder => builder.part('Scan', 'scanner: BarcodeReader').part('Route', 'router: Diverter'))
    .connect('Sorter', 'Scan', 'delegation').connect('Scan', 'Route', undefined, { label: 'route request' }).build();
  assert.deepEqual(actual, parseModel(input));
  for (const edge of actual.edges) assert.deepEqual(edgeNotation(edge), { source: 'none', target: 'none', dashed: false });
});

test('interfaces cannot contain parts of a structured classifier', () => {
  const result = validateModel({ type: 'composite-structure', nodes: [
    { id: 'Access', kind: 'provided-interface' }, { id: 'Role', kind: 'part', parent: 'Access' },
  ] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['invalid-parent', 'nodes.1.parent']]);
});

for (const renderer of rendererNames) test(`Composite Structure roles clear the Class member rows in ${renderer}`, async () => {
  const { layout, svg } = await render(input, { renderer });
  const [owner, ...parts] = layout.nodes;
  assert.ok(svg.includes('data-node="Sorter" data-kind="class"'));
  assert.ok(svg.includes('>queue: ParcelQueue</text>'));
  assert.ok(svg.includes('data-kind="delegation"'));
  for (const part of parts) {
    assert.equal(part.node.parent, owner.node.id);
    assert.ok(part.x > owner.x && part.x + part.width < owner.x + owner.width);
    assert.ok(part.y > owner.y + owner.headerHeight + 50);
    assert.ok(part.y + part.height < owner.y + owner.height);
    assert.equal(part.compartments.length, 0);
  }
  assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Sorter', 'Scan'], ['Scan', 'Route']]);
});
