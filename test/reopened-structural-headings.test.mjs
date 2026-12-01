import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, render, rendererNames, validateModel } from '@inkstick/core';

test('reopened headings retain their source origin or move to a new multiline Class body', async () => {
  const source = await readFile(new URL('../examples/reopened-structural-headings.ink', import.meta.url), 'utf8');
  const compiled = compileText(source);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  assert.equal(validateModel(compiled.input).ok, true);
  assert.deepEqual(compiled.input.nodes.map(node => [node.id, node.label]), [
    ['Archive', 'Manifest archive'], ['Ledger', 'Later ledger caption'], ['Receipt', 'Dispatch receipt'],
  ]);
  assert.deepEqual(compiled.input.nodes[1].attributes.map(member => member.name), ['arrival', 'seal']);
  assert.deepEqual([0, 1, 2].map(index => {
    const at = compiled.sourceMap[`nodes.${index}.label`];
    return [at.line, at.column];
  }), [[2, 9], [8, 9], [12, 8]]);
  for (const renderer of rendererNames) {
    const { svg } = await render(compiled.input, { renderer });
    for (const text of ['Manifest archive', 'Later ledger caption', 'Dispatch receipt', 'seal']) assert.ok(svg.includes(text));
    assert.equal(svg.includes('Receiving ledger'), false);
  }
});

test('a plain first heading persists through a later explicit quote', () => {
  for (const source of [
    'class Slot\nclass "New title" as Slot',
    'package Slot {\n}\npackage "New title" as Slot {\n}',
    'circle Slot\ncircle "New title" as Slot',
    'class Desk\n() Slot\n() "New title" as Slot',
  ]) {
    const compiled = compileText(source);
    assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
    assert.equal(compiled.input.nodes.find(node => node.id === 'Slot').label, undefined);
  }
});
