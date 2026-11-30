import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, render } from '@inkstick/core';

test('an earlier whole clause supplier takes precedence at later link ends', async () => {
  const source = await readFile(new URL('../examples/source-whole-clause-suppliers.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  const [row, clause, after] = result.input.edges;
  const supplier = result.input.nodes.find(({ id }) => id === clause.to);
  assert.deepEqual([supplier.kind, supplier.label, supplier.qualifiedName], ['interface', 'Counter::status', ['Counter::status']]);
  assert.deepEqual([row.from, row.to, row.toMember], ['Before', 'Counter', 'status']);
  assert.deepEqual([after.from, after.to, after.toMember], ['After', supplier.id, undefined]);
  assert.equal(result.sourceMap['edges.2.toMember'], undefined);
  assert.deepEqual(result.sourceMap['edges.2.to'], { line: 9, column: 11 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(result.input, { renderer });
    assert.deepEqual(layout.edges.map(({ edge }) => edge.to), ['Counter', supplier.id, supplier.id]);
  }
});

test('quoted suppliers allocate in declaration order before later links without stray receivers', async () => {
  const source = 'class Review extends "Base::read, Base::write"\nBase::write --> Base::read\nclass "Schedule card"';
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.nodes.map(({ id, label }) => [id, label]), [
    ['Review', undefined], ['_text_element_1', 'Schedule card'],
    ['_text_element_2', 'Base::read'], ['_text_element_3', 'Base::write'],
  ]);
  assert.deepEqual(compiled.input.edges.map(({ from, to }) => [from, to]), [
    ['Review', '_text_element_2'], ['Review', '_text_element_3'], ['_text_element_3', '_text_element_2'],
  ]);
  const include = createMemoryIncludeResolver({ 'broken.iuml': '\n  class Review extends Base:read' });
  const malformed = await compileTextAsync('!include broken.iuml', { include });
  assert.equal(malformed.ok, false);
  const [error] = malformed.diagnostics;
  assert.equal(error.code, 'text-syntax');
  assert.deepEqual([error.location.file, error.location.line, error.location.column], ['broken.iuml', 2, 28]);
  const root = compileText('class Review extends .Base');
  assert.equal(root.input.nodes[1].qualifiedName, undefined);
  assert.equal(root.input.edges[0].to, 'Base');
});
