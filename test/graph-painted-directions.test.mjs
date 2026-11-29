import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/graph-painted-directions.ink', import.meta.url), 'utf8');

test('a styled State arrow keeps semantic direction, placement and its independent pen', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.edges.map(({ from, to, kind, layout, style }) => [from, to, kind, layout, style]), [
    ['Waiting', 'Review', 'transition', { direction: 'right' }, { color: '#000080', line: 'dashed', width: 3 }],
    ['Record', 'Review', 'transition', { direction: 'right' }, { color: '#008000' }],
  ]);
  const line = example.split('\n')[4];
  assert.deepEqual(result.sourceMap['edges.0.layout.direction'], { line: 5, column: line.indexOf('ri') + 1 });
  assert.deepEqual(result.sourceMap['edges.0.style.color'], { line: 5, column: line.indexOf('#navy') + 1 });
  assert.deepEqual(result.sourceMap['edges.0.style.width'], { line: 5, column: line.indexOf('thickness') + 1 });
});

test('paint before a placement token preserves its physical source column', () => {
  const source = 'class Start\nclass Finish\nStart -[#gold]left-> Finish';
  const result = compileText(source);
  assert.ok(result.ok);
  assert.equal(result.input.edges[0].layout.direction, 'left');
  assert.deepEqual(result.sourceMap['edges.0.layout.direction'], { line: 3, column: 15 });
  assert.deepEqual(result.sourceMap['edges.0.style.color'], { line: 3, column: 9 });
  const invalid = compileText(source.replace('left', 'lef'));
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics[0].location, { line: 3, column: 15 });
  assert.deepEqual(invalid.diagnostics[0].endLocation, { line: 3, column: 18 });
});

for (const renderer of rendererNames) {
  test(`${renderer} renders painted State directions and selectable transition captions`, async () => {
    const { svg } = await render(example, { renderer });
    assert.match(svg, /stroke="#000080"[^>]+stroke-width="3"[^>]+stroke-dasharray=/);
    assert.match(svg, /stroke="#008000"/);
    assert.match(svg, /select the next receipt/);
    assert.match(svg, /record the approval/);
  });
}
