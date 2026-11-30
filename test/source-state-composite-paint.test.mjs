import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

test('modifier-first composite outlines retain their scope and draw the requested pen', async () => {
  const source = await readFile(new URL('../examples/source-state-composite-paint.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.nodes[0].style, { line: 'dotted', color: '#000080' });
  assert.deepEqual(result.input.nodes[0].body, []);
  assert.equal(result.input.nodes.find(node => node.id === 'Ready').parent, 'Packing');
  assert.deepEqual(result.sourceMap['nodes.0.style.line'], { line: 2, column: 16 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(result.input, { renderer });
    assert.match(svg, /#000080/i);
    assert.ok(svg.includes('data-node="Packing"'));
  }
});

test('composite paint selects its grammar at the first clause or compact border', () => {
  const bad = compileText('state Packing #line:navy;line.dotted { }');
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.diagnostics.map(({ code, location }) => [code, location]), [
    ['text-syntax', { line: 1, column: 15 }],
  ]);
  const leaf = compileText('state Packing #back:aliceblue;line:navy');
  assert.deepEqual(leaf.input.nodes[0].style, { background: '#f0f8ff', color: '#000080' });
  const compact = compileText('state Packing #back:aliceblue ##[bold] { }');
  assert.equal(compact.input.nodes[0].container, true);
  assert.deepEqual(compact.input.nodes[0].style, { background: '#f0f8ff', line: 'bold' });
});
