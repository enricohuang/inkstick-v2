import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { edgeNotation, parseText, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/package-imports.json', import.meta.url), 'utf8'));

test('Package import and merge preserve kinds and render their distinct keyword labels', async () => {
  for (const renderer of rendererNames) {
    const { layout } = await render(input, { renderer });
    assert.deepEqual(layout.edges.map(({ edge, labels }) => [edge.kind, labels[0].lines]), [
      ['import', ['«import»', 'shared types']], ['merge', ['«merge»']],
    ]);
    assert.deepEqual(edgeNotation(layout.edges[0].edge), { source: 'none', target: 'open', dashed: true });
  }
});

test('a Package relation can suppress its keyword and retain its authored caption', async () => {
  const [edge] = input.edges;
  const { layout } = await render({ ...input, edges: [{ ...edge, showKindLabel: false }] });
  assert.deepEqual(layout.edges[0].labels[0].lines, ['shared types']);
});

test('a source keyword caption remains a Dependency and a Class graph checks its own allowed kinds', () => {
  const text = 'diagram package\npackage Cart\npackage Types\nCart ..> Types : <<import>>';
  const { edges } = parseText(text);
  assert.equal(edges[0].kind, 'dependency');
  assert.equal(edges[0].label, '«import»');
  assert.equal(validateModel({ ...input, type: 'class' }).diagnostics[0].code, 'notation');
});
