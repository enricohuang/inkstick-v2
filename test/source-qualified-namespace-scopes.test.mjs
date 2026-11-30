import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-qualified-namespace-scopes.ink', import.meta.url), 'utf8');

test('dotted namespace scopes open and restore their package paths in source order', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes.map(({ id, parent, qualifiedName, label }) => [id, parent, qualifiedName, label]), [
    ['Fleet', undefined, undefined, undefined],
    ['Receiving', 'Fleet', ['Fleet', 'Receiving'], 'Receiving'],
    ['Manifest', 'Receiving', ['Fleet', 'Receiving', 'Manifest'], undefined],
    ['Seal', 'Receiving', ['Fleet', 'Receiving', 'Seal'], undefined],
    ['Dispatch', 'Fleet', ['Fleet', 'Dispatch'], 'Outbound desk'],
    ['Pickup', 'Dispatch', ['Fleet', 'Dispatch', 'Pickup'], undefined],
    ['Shift', undefined, undefined, undefined],
  ]);
  assert.deepEqual(result.sourceMap['nodes.0.kind'], { line: 3, column: 11 });
  assert.deepEqual(result.sourceMap['nodes.4.label'], { line: 8, column: 11 });
  assert.deepEqual(result.sourceMap['nodes.4.qualifiedName'], { line: 8, column: 30 });
});

test('reopening a namespace keeps its original canonical path and locates a malformed segment', () => {
  const input = 'namespace Fleet.Receiving {\nclass Manifest\n}\nnamespace Fleet.Receiving {\nclass Seal\n}';
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.nodes.length, 4);
  assert.deepEqual(result.sourceMap['nodes.1.kind'], { line: 4, column: 1 });
  assert.deepEqual(result.sourceMap['nodes.1.qualifiedName'], { line: 1, column: 11 });
  const invalid = compileText('namespace Fleet..Receiving {\nclass Manifest\n}');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(invalid.diagnostics[0].location, { line: 1, column: 16 });
});

for (const renderer of rendererNames) {
  test(renderer + ' draws both scopes inside their shared implicit root', async () => {
    const { svg, layout } = await render(source, { renderer });
    assert.equal(layout.nodes.filter(({ node }) => node.id === 'Fleet').length, 1);
    assert.deepEqual(layout.nodes.filter(({ node }) => node.parent === 'Fleet').map(({ node }) => node.id).sort(),
      ['Dispatch', 'Receiving']);
    assert.ok(svg.includes('Outbound desk'));
  });
}
