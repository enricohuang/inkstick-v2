import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-compact-terminal-directions.ink', import.meta.url), 'utf8');

test('a terminal direction consumes its precise source span before binding a qualified target', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  assert.deepEqual(result.input.edges.map(edge => [edge.from, edge.to, edge.layout.direction]), [
    ['Anchor', names.find(['Gate', 'Item'])[0].id, 'left'],
    ['Anchor', names.find(['LeftGate', 'Review'])[0].id, 'right'],
  ]);
  assert.deepEqual(result.sourceMap['edges.0.layout.direction'], { line: 6, column: 9 });
  const [warning] = result.diagnostics;
  assert.equal(warning.code, 'text-compact-direction');
  assert.deepEqual(warning.location, { line: 6, column: 9 });
  assert.deepEqual(warning.endLocation, { line: 6, column: 22 });
});

test('a whole-element keyword followed by a compact shaft remains a source endpoint', () => {
  const result = compileText('class Gate.Item\nhide .rightGate.Item');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.edges.map(({ from, to }) => [from, to]), [['hide', 'Item']]);
  assert.equal(result.input.viewRules, undefined);
  assert.equal(result.diagnostics[0].code, 'text-compact-direction');
});

for (const renderer of rendererNames) {
  test(renderer + ' preserves both authored target names for drawing', async () => {
    const { svg, layout } = await render(source, { renderer });
    assert.match(svg, />Item<\/text>/);
    assert.match(svg, />Review<\/text>/);
    assert.deepEqual(layout.edges.map(({ edge }) => edge.to), ['Item', 'Review']);
  });
}
