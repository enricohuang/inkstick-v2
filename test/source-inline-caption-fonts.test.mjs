import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/source-inline-caption-fonts.ink', import.meta.url), 'utf8');

test('legacy arrow font choices outrank later defaults on inline State captions', async () => {
  const source = compileText(fixture);
  assert.equal(source.ok, true);
  const rules = source.input.styleRules;
  const fontSize = rules.findIndex(rule => rule.selector.labelPlacement === 'node' && rule.style.text?.size === 23);
  assert.deepEqual(source.sourceMap[`styleRules.${fontSize}.style.text.size`], { line: 5, column: 12 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(source.input, { renderer });
    const [inline, adjacent] = layout.edges;
    assert.deepEqual(inline.edge.style.text, { color: '#000080', font: 'Caption Book', size: 23, bold: true, italic: true });
    assert.deepEqual(adjacent.edge.style.text, { color: '#006400', font: 'Caption Book', size: 16 });
    assert.equal(inline.labels[0].inlineNode, true);
  }
});

test('State aliases keep winning font rules and locate active and replaced overflows', async () => {
  const compile = options => compileText(['state A', 'state B', ...options, 'A -[node]-> B : confirm'].join('\n'));
  const active = compile(['skinparam StateArrowFontSize 2147483648']);
  assert.equal(active.ok, false);
  assert.equal(active.diagnostics.at(-1).code, 'text-syntax');
  assert.deepEqual(active.diagnostics.at(-1).location, { line: 3, column: 1 });
  const replaced = compile(['skinparam StateArrowFontSize 2147483648', 'skinparam ArrowFontSize 22', 'skinparam StateArrowFontStyle bold']);
  assert.equal(replaced.ok, true);
  assert.equal(replaced.diagnostics.at(-1).code, 'text-style-noop');
  assert.deepEqual(replaced.diagnostics.at(-1).location, { line: 3, column: 1 });
  const { layout } = await render(replaced.input);
  assert.deepEqual(layout.edges[0].edge.style.text, { size: 22, bold: true, italic: false });
});
