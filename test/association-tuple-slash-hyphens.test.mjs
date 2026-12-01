import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const setup = 'class A\nclass B\nA -- B\n(A, B) .. ';
const example = await readFile(new URL('../examples/association-tuple-slash-boxes.ink', import.meta.url), 'utf8');

test('a glued slash caption with trailing punctuation reports the physical suffix', () => {
  const cases = [
    ['/trail-', 17, 'Unexpected text "-".'],
    ['/trail--', 17, 'Unexpected text "--".'],
    ['/trail!-', 17, 'Unexpected text "!-".'],
    ['/trail- : report', 17, 'Unexpected text "- : report".'],
    ['/-', 11, 'Expected an element source name or quoted name.'],
    ['/é-', 13, 'Unexpected text "-".'],
  ];
  for (const [tail, column, message] of cases) {
    const result = compileText(setup + tail);
    assert.equal(result.ok, false, tail);
    const diagnostic = result.diagnostics.find(item => item.severity === 'error');
    assert.equal(diagnostic.code, 'text-syntax');
    assert.deepEqual(diagnostic.location, { line: 4, column });
    assert.equal(diagnostic.message, message);
  }
});

test('a separate box and a quoted slash name retain their independent tether labels', async () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const labels = result.input.edges.map(edge => {
    const box = result.input.nodes.find(node => node.id === edge.associationClass);
    return [box.label ?? box.id, edge.associationAttachment.label];
  });
  assert.deepEqual(labels, [['/trail-', 'audit stamp'], ['Record', 'record receipt']]);
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    assert.match(drawing.svg, /audit stamp/);
    assert.match(drawing.svg, /record receipt/);
  }
});
