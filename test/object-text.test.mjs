import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseText, render, validateModel } from '@inkstick/core';

const source = await readFile(new URL('../examples/object.ink', import.meta.url), 'utf8');

test('Object declarations and literal slots lower to the canonical instance model', () => {
  const model = parseText(source);
  assert.equal(model.type, 'object');
  assert.deepEqual(model.nodes.map(node => [node.id, node.kind, node.label, node.attributes]), [
    ['cart', 'object', 'cart : Cart', ['quantity = 2']],
    ['item', 'object', 'item : Book', []],
  ]);
  assert.deepEqual(model.edges, [{ from: 'cart', to: 'item', kind: 'link', layout: { direction: 'right', priority: 'normal' } }]);
});

test('a declaration-shaped literal slot does not select a Class diagram', () => {
  const model = parseText('object cart {\n  class Literal {\n}');
  assert.equal(model.type, 'object');
  assert.deepEqual(model.nodes[0].attributes, ['class Literal {']);
});

test('Object link notation paints triangle views while classifier validation stays strict', async () => {
  const model = parseText('object cart\nobject item\ncart --|> item');
  assert.deepEqual(model.edges.map(({ kind, linkNotation }) => [kind, linkNotation]), [['link', 'generalization']]);
  assert.match((await render(model)).svg, /data-kind="link" data-source-marker="none" data-target-marker="triangle"/);
  const bad = { ...model, type: 'class', edges: [{ from: 'cart', to: 'item', kind: 'generalization' }] };
  assert.equal(validateModel(bad).diagnostics[0].code, 'classifier-endpoint');
});

test('mixed Class and Object declarations preserve instance identity', () => {
  const model = parseText('object cart\nclass Cart\nCart -- cart');
  assert.equal(model.type, 'class');
  assert.deepEqual(model.nodes.map(({ kind }) => kind), ['object', 'class']);
});
