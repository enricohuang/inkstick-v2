import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-qualified-whole-controls.ink', import.meta.url), 'utf8');

test('whole-element controls bind forward paths within the exact lexical namespace', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  assert.deepEqual(result.input.viewRules.map(({ selector }) => selector.value), [names.find(['Receiving', 'Hold'])[0].id]);
  assert.deepEqual(result.sourceMap['viewRules.0.selector.value'], { line: 3, column: 6 });
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location]), [
    ['text-notation-noop', { line: 10, column: 8 }],
  ]);
});

test('a pending whole-element control uses the final delimiter while a disabled delimiter keeps a literal dot', () => {
  const changed = compileText('hide Receiving::Dock\nclass Receiving.Dock\nset separator ::');
  assert.ok(changed.ok, JSON.stringify(changed.diagnostics));
  assert.deepEqual(changed.input.viewRules.map(({ selector }) => selector.value), ['Dock']);
  const literal = compileText('set separator none\nclass Receiving.Dock\nclass Hold\nremove Receiving.Dock');
  assert.ok(literal.ok, JSON.stringify(literal.diagnostics));
  const names = new NodeNameIndex(literal.input.nodes);
  assert.equal(literal.input.viewRules[0].selector.value, names.find(['Receiving.Dock'])[0].id);
});

for (const renderer of rendererNames) {
  test(renderer + ' retains the cross-scope relationship and one visible Hold', async () => {
    const { svg, layout } = await render(source, { renderer });
    assert.equal(Array.from(svg.matchAll(/>Hold<\/text>/g)).length, 1);
    assert.equal(layout.edges.length, 1);
  });
}
