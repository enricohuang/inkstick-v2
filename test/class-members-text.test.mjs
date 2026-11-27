import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, diagram, parseText, renderSvg } from '@inkstick/core';

const source = await readFile(new URL('../examples/class-members.ink', import.meta.url), 'utf8');

test('the Class member source and structured builder produce equivalent models and SVG', async () => {
  const model = diagram('class').class('Account', 'Account', {
    attributes: [{ name: 'balance', type: 'Decimal', visibility: 'private' }],
    operations: [{ name: 'credit', type: 'void', parameters: ['amount: Decimal'], visibility: 'public' }],
  }).build();
  assert.deepEqual(parseText(source), model);
  assert.equal(await renderSvg(source), await renderSvg(model));
});

test('Class member parsing keeps generic parameter commas and modifier semantics', () => {
  const model = parseText('abstract class Cache {\n+ {static} find(keys: Map<K, V>, limit: Int): Entry\n}');
  assert.equal(model.nodes[0].abstract, true);
  assert.deepEqual(model.nodes[0].operations, [{
    name: 'find', parameters: ['keys: Map<K, V>', 'limit: Int'],
    type: 'Entry', visibility: 'public', static: true,
  }]);
});

test('Class bodies preserve literal nested declaration rows and allow external member rows', () => {
  const model = parseText('class Work {\n  class Nested {\n}\nWork : # items: Item [0..*]');
  assert.equal(model.nodes.length, 1);
  assert.deepEqual(model.nodes[0].attributes, [
    'class Nested {',
    { name: 'items', type: 'Item', visibility: 'protected', multiplicity: '0..*' },
  ]);
});

test('Class member source locations distinguish contained rows and an unclosed body', () => {
  const pass = compileText(source);
  assert.equal(pass.ok, true);
  assert.deepEqual(pass.sourceMap['nodes.0.operations.0'], { line: 4, column: 3 });
  const fail = compileText('diagram class\n  class Work {\n    name: String');
  assert.equal(fail.ok, false);
  assert.equal(fail.diagnostics[0].message, 'Unclosed element block.');
  assert.deepEqual(fail.diagnostics[0].location, { line: 2, column: 3 });
  assert.deepEqual(fail.diagnostics[0].expected, ['}']);
});
