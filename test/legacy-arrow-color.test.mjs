import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const read = name => readFile(new URL('../examples/legacy-arrow-color-' + name + '.ink', import.meta.url), 'utf8');
const [graph, sequence] = await Promise.all(['class', 'sequence'].map(read));
const participants = 'participant Desk\nparticipant Records\nDesk -> Records : file the signed release';
const scoped = '<style>\nsequenceDiagram { Arrow { LineColor #129658; } }\n</style>\n';

test('ArrowColor shares an authored legacy origin across graph and message defaults', () => {
  const location = { line: 2, column: 1, file: 'paint.ink' };
  const compiled = compileText(graph, { sourceName: location.file });
  assert.ok(compiled.ok);
  const expected = { color: '#bd2922',
    strokeGradient: { kind: 'linear-gradient', from: '#bd2922', to: '#294ba7', direction: 'horizontal' } };
  assert.deepEqual(compiled.input.styleRules.map(rule => [rule.selector.target, rule.style]),
    [['edge', expected], ['message', expected]]);
  assert.deepEqual(compiled.sourceMap['styleRules.0.style.color'], location);
  const block = compileText(sequence);
  assert.ok(block.ok);
  assert.equal(block.input.styleRules[1].selector.diagram, 'sequence');
  assert.deepEqual(block.input.styleRules[1].style, { color: '#bd2922', strokeGradient: null, headGradient: expected.strokeGradient });
});

test('literal legacy paints and CSS keep their written precedence and reset gradients', async () => {
  const input = scoped + 'skinparam ArrowColor #bd2922|#294ba7\nskinparamlocked ArrowColor teal\n' + participants;
  const compiled = compileText(input);
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.styleRules[0].style, { color: '#129658', strokeGradient: null, headGradient: null });
  const drawing = await render(input, { metadata: false });
  assert.deepEqual(drawing.layout.rows[0].event.style, { color: '#008080', strokeGradient: null, headGradient: null });
  const ignored = validate('skinparam ClassArrowColor teal\n' + participants);
  assert.ok(ignored.ok);
  assert.equal(ignored.diagram.styleRules, undefined);
  assert.match(ignored.diagnostics[0].message, /Unregistered skinparam classarrowcolor/);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders legacy gradient defaults in both families`, async () => {
    const options = { renderer, metadata: false };
    const relationship = await render(graph, options);
    assert.match(relationship.svg, /<path\b[^>]*stroke="url\(#inkstick-gradient-/);
    const conversation = await render(sequence, options);
    assert.match(conversation.svg, /<polygon\b[^>]*fill="url\(#inkstick-gradient-/);
    assert.equal(conversation.layout.rows[0].event.style.strokeGradient, null);
    assert.equal(conversation.layout.rows[1].event.style.headGradient, null);
  });
}
