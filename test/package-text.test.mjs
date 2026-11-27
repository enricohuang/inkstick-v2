import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, validate } from '@inkstick/core';

const text = await readFile(new URL('../examples/package.ink', import.meta.url), 'utf8');

test('Package source preserves both the frame parent and namespace path', () => {
  const model = parseText(text);
  assert.equal(model.type, 'package');
  const byName = new Map(model.nodes.map(node => [node.id, node]));
  assert.equal(byName.get('Shelf').parent, 'Library');
  assert.deepEqual(byName.get('Book').qualifiedName, ['Library', 'Shelf', 'Book']);
  assert.equal(byName.get('Book').parent, 'Shelf');
  assert.equal(byName.get('Catalog').parent, undefined);
});

test('package scopes remain available in a Class declaration source', () => {
  const model = parseText('package "Public Library" as Lib {\n  class Entry\n}');
  assert.equal(model.type, 'class');
  assert.deepEqual(model.nodes.map(({ id, kind }) => [id, kind]), [['Lib', 'package'], ['Entry', 'class']]);
  assert.deepEqual(model.nodes[1].qualifiedName, ['Lib', 'Entry']);
});

test('empty packages retain a declared container', () => {
  const r = compileText('diagram package\npackage Lib {\n  package Inner {}\n}');
  assert.equal(r.ok, true);
  assert.equal(r.input.nodes[1].container, true);
  assert.equal(r.input.nodes[0].container, undefined);
});

test('implicit scope closure retains a physical warning through SVG rendering', async () => {
  const source = 'diagram package\npackage Empty {';
  const result = validate(source);
  assert.equal(result.ok, true);
  assert.equal(result.diagnostics[0].code, 'text-implicit-close');
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 1 });
  assert.equal((await render(source)).diagnostics[0].code, 'text-implicit-close');
});
