import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/layout-group-clause-suppliers.ink', import.meta.url), 'utf8');

test('inferred clauses join the first active layout groups at their authored tokens', async () => {
  const compiled = compileText(fixture);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.layoutGroups, [
    { members: ['Validator', 'Checker', 'LayoutBase', 'Formatter', 'Reporter'] },
    { members: ['LayoutBase', 'Formatter', 'Reporter'] },
  ]);
  const lines = fixture.split('\n');
  assert.deepEqual(compiled.sourceMap['layoutGroups.0.members.0'], { line: 5, column: lines[4].indexOf('Validator') + 1 });
  assert.deepEqual(compiled.sourceMap['layoutGroups.1.members.0'], { line: 7, column: lines[6].indexOf('LayoutBase') + 1 });
  assert.equal(compiled.input.nodes.find(node => node.id === 'Validator').kind, 'interface');
  assert.equal(compiled.input.nodes.find(node => node.id === 'LayoutBase').kind, 'class');
  const { layout } = await render(compiled.input);
  assert.ok(layout.edges.some(({ edge }) => edge.from === 'Checker' && edge.to === 'Validator'));
});

test('a supplier first inferred outside the group remains an ordinary resolved reference', () => {
  const compiled = compileText('class Outer extends Base\ntogether {\n  class Inner extends Base\n  class Leaf extends Next\n}\nclass Base');
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.layoutGroups, [{ members: ['Inner', 'Next', 'Leaf'] }]);
  assert.deepEqual(compiled.input.edges.map(({ from, to }) => [from, to]), [['Outer', 'Base'], ['Inner', 'Base'], ['Leaf', 'Next']]);
});
