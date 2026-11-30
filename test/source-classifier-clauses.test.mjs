import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, exportXmi, render } from '@inkstick/core';

test('declaration clauses keep class members and bind semantic parents and contracts', async () => {
  const source = await readFile(new URL('../examples/source-classifier-clauses.ink', import.meta.url), 'utf8');
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  const { input, sourceMap } = compiled;
  assert.deepEqual(input.nodes.map(({ id, kind }) => [id, kind]), [
    ['Shipment', 'class'], ['Road', 'class'], ['Rail', 'class'], ['Traceable', 'interface'], ['Assignable', 'interface'],
  ]);
  assert.equal(input.nodes[1].operations[0].name, 'assign');
  assert.deepEqual(input.nodes[1].templateParameters, ['Key']);
  assert.deepEqual(input.edges.map(({ from, to, kind, realizationType }) => [from, to, kind, realizationType]), [
    ['Road', 'Shipment', 'generalization', undefined],
    ['Road', 'Traceable', 'realization', 'interface'],
    ['Road', 'Assignable', 'realization', 'interface'],
    ['Rail', 'Shipment', 'generalization', undefined],
    ['Rail', 'Traceable', 'realization', 'interface'],
  ]);
  assert.equal(sourceMap['edges.1.realizationType'].column, source.split('\n')[3].indexOf('implements') + 1);
  assert.equal(sourceMap['edges.2.to'].column, source.split('\n')[3].indexOf('Assignable') + 1);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(input, { renderer });
    assert.deepEqual(layout.inheritanceGroups.map(group => group.parent), ['Shipment', 'Traceable']);
    assert.deepEqual(layout.edges.map(({ edge }) => edge), input.edges);
  }
  const xmi = exportXmi(input);
  assert.equal(xmi.xml.includes('<UML:Generalization '), true);
  assert.equal(xmi.xml.includes('name="realize" baseClass="Abstraction"'), true);
});

test('later declarations own supplier interpretation and physical include diagnostics', async () => {
  const include = createMemoryIncludeResolver({
    'routes.iuml': 'class Loader implements Entry\nclass Writer extends "Vehicle, Alternate"',
    'invalid.iuml': '\n  class Loader extends Entry,',
  });
  const result = await compileTextAsync('!include routes.iuml\nclass Entry', { include });
  assert.equal(result.ok, true);
  assert.equal(result.input.edges[0].realizationType, 'generic');
  assert.deepEqual(result.input.nodes.map(n => [n.id, n.kind]), [
    ['Loader', 'class'], ['Writer', 'class'], ['Entry', 'class'], ['Vehicle', 'class'], ['Alternate', 'class'],
  ]);
  const at = result.sourceMap['edges.2.to'];
  assert.deepEqual([at.file, at.line, at.column], ['routes.iuml', 2, 32]);
  const bad = await compileTextAsync('!include invalid.iuml', { include });
  assert.equal(bad.ok, false);
  assert.equal(bad.diagnostics[0].code, 'text-syntax');
  assert.deepEqual([bad.diagnostics[0].location.file, bad.diagnostics[0].location.line], ['invalid.iuml', 2]);
  const paired = compileText('package Hub {\n class Courier extends Load\n}\nclass Load');
  assert.equal(paired.ok, true);
  const supplier = paired.input.nodes.find(node => node.id === paired.input.edges[0].to);
  assert.equal(supplier.parent, 'Hub');
  assert.deepEqual(supplier.qualifiedName, ['Hub', 'Load']);
});
