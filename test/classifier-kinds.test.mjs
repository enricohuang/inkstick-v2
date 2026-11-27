import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseText, render, rendererNames, validateModel } from '@inkstick/core';

const source = await readFile(new URL('../examples/classifiers.ink', import.meta.url), 'utf8');

test('classifier source admits distinct canonical Interface, Enumeration and DataType kinds', () => {
  const model = parseText(source);
  assert.deepEqual(model.nodes.map(({ kind }) => kind), ['interface', 'datatype', 'enumeration', 'class']);
  assert.deepEqual(model.nodes[0].operations, [{
    name: 'lookup', type: 'Entry', parameters: [], visibility: 'public',
  }]);
  assert.deepEqual(model.nodes[2].body, ['Available', 'Reserved']);
  assert.equal(model.edges[0].kind, 'realization');
});

test('the classifier glyphs and compartments preserve family-specific headings in both styles', async () => {
  for (const renderer of rendererNames) {
    const { layout } = await render(source, { renderer });
    const [contract, data, enumeration] = layout.nodes;
    assert.deepEqual(contract.header.map(row => row.text), ['«interface»', 'Catalog']);
    assert.deepEqual(data.header.map(row => row.text), ['«dataType»', 'Price']);
    assert.deepEqual(enumeration.header.map(row => row.text), ['«enumeration»', 'Availability']);
    assert.deepEqual(enumeration.compartments.map(rows => rows.map(row => row.text)), [['Available', 'Reserved']]);
  }
});

test('Interface builder retains realization direction and strict Interface generalization', () => {
  const builder = diagram('class').class('Library').interface('Catalog');
  const realization = builder.realize('Library', 'Catalog').build().edges[0];
  assert.deepEqual([realization.from, realization.to, realization.kind], ['Library', 'Catalog', 'realization']);
  const bad = validateModel({ type: 'class', nodes: [
    { id: 'Catalog', kind: 'interface' }, { id: 'Library', kind: 'class' },
  ], edges: [{ from: 'Catalog', to: 'Library', kind: 'generalization' }] });
  assert.ok(bad.diagnostics.some(({ code }) => code === 'interface-generalization'));
});

test('a Package scope supports classifier kinds and retains namespace identity', () => {
  const model = parseText('diagram package\npackage Catalogue {\n  interface Query\n  datatype Key\n}');
  assert.deepEqual(model.nodes.slice(1).map(({ kind, qualifiedName }) => [kind, qualifiedName]), [
    ['interface', ['Catalogue', 'Query']], ['datatype', ['Catalogue', 'Key']],
  ]);
});
