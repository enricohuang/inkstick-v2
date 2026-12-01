import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render, rendererNames } from '@inkstick/core';

const base = 'class Counter\nclass Receipt\n';
const example = await readFile(new URL('../examples/relationship-label-visibility.ink', import.meta.url), 'utf8');

test('compact caption visibility coexists with reversed relationships and quoted end captions', async () => {
  const model = parseText(example);
  assert.deepEqual(model.edges.map(edge => edge.labelPresentation?.visibility), ['private', 'protected', 'package', undefined]);
  assert.equal(model.edges[0].label, 'sign returned tool()');
  assert.equal(model.edges[0].targetRole, 'copies');
  assert.deepEqual([model.edges[1].from, model.edges[1].to, model.edges[1].labelDirection], ['Ledger', 'Receipt', 'source']);
  assert.ok(model.nodes.every(node => node.operations.length === 0));
  for (const renderer of rendererNames) {
    const { svg } = await render(model, { renderer });
    assert.equal([...svg.matchAll(/data-relationship-visibility=/g)].length, 3);
  }
});

test('the visibility marker and decoded payload retain separate physical include columns', () => {
  const statement = String.raw`  Counter -- Receipt : >  # << audit >> copy\n  renew`;
  const compiled = compileText(base + '!include loan.ink', {
    sourceName: 'main.ink', include: createMemoryIncludeResolver({ 'loan.ink': statement }),
  });
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  assert.equal(compiled.input.edges[0].label, '«audit» copy\n  renew');
  const path = 'edges.0.labelPresentation';
  const marker = compiled.sourceMap[path + '.visibility'];
  assert.deepEqual(marker, compiled.sourceMap[path]);
  assert.deepEqual(marker, { file: 'loan.ink', line: 1, column: statement.indexOf('#') + 1,
    expansionTrace: [{ file: 'main.ink', line: 3, column: 1 }] });
  const firstRow = compiled.sourceMap['edges.0.label.$display.0'];
  assert.equal(firstRow.column, statement.indexOf('<<') + 1);
  assert.equal(firstRow.displayColumns[1], statement.indexOf('audit') + 1);
  assert.equal(firstRow.displayColumns[8], statement.indexOf('copy') + 1);
  assert.equal(compiled.sourceMap['edges.0.label.$display.1'].displayColumns[2], statement.indexOf('renew') + 1);
});

test('only a nonempty first-row marker annotates a Graph caption', () => {
  for (const literal of ['+', '**+ tag**', '{static} + shared', String.raw`\# copy`, '+\\nrenew', 'copy\\n+ renew']) {
    const [edge] = parseText(base + `Counter -- Receipt : ${literal}`).edges;
    assert.equal(edge.labelPresentation, undefined, literal);
  }
  const [quoted] = parseText(base + 'Counter -- Receipt : "-receipt"').edges;
  assert.equal(quoted.labelPresentation.visibility, 'private');
  assert.equal(quoted.label, 'receipt');
  const [transition] = parseText('state Counter\nstate Receipt\nCounter --> Receipt : + submit').edges;
  assert.equal(transition.labelPresentation, undefined);
  assert.equal(parseText('Counter -> Receipt : + submit').events[0].label, '+ submit');
});
