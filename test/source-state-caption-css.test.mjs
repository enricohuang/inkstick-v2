import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/source-state-caption-css.ink', import.meta.url), 'utf8');

test('CSS root and arrow fonts preserve the skin font applied to an inline State caption', async () => {
  const compiled = compileText(fixture);
  assert.equal(compiled.ok, true);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(compiled.input, { renderer });
    assert.deepEqual(layout.edges[0].edge.style.text, { size: 20, color: '#000080' });
    assert.deepEqual(layout.edges[1].edge.style.text, { size: 16, color: '#800000', bold: false, italic: true });
    const heading = [...svg.matchAll(/<text\b([^>]*)>Draft<\/text>/g)][0]?.[1];
    assert.ok(heading?.includes('font-size="17"') && heading.includes('fill="#006400"'));
  }
});

test('unused or replaced CSS arrow size overflow retains its physical warning', async () => {
  const compile = (role, sizes, arrow) => compileText([
    '<style>', `${role} { ${sizes} }`, '</style>', 'state A', 'state B', `A ${arrow} B : confirm`,
  ].join('\n'));
  const node = compile('arrow', 'FontSize 2147483648;', '-[node]->');
  assert.equal(node.ok, true);
  assert.equal(node.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(node.diagnostics[0].location, { line: 2, column: 8 });

  const replaced = compile('arrow', 'FontSize 2147483648; FontSize 19;', '-->');
  assert.equal(replaced.ok, true);
  assert.equal(replaced.diagnostics[0].code, 'text-style-noop');
  assert.equal((await render(replaced.input)).layout.edges[0].edge.style.text.size, 19);

  const adjacent = compile('arrow', 'FontSize 2147483648;', '-->');
  assert.equal(adjacent.ok, false);
  assert.equal(adjacent.diagnostics.at(-1).code, 'text-syntax');
  const root = compile('root', 'FontSize 2147483648;', '-[node]->');
  assert.equal(root.ok, false);
  assert.deepEqual(root.diagnostics.at(-1).location, { line: 2, column: 7 });
});
