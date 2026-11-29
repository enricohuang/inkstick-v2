import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-message-class-style.ink', import.meta.url), 'utf8');
const people = 'participant Desk\nparticipant Records\n';
const sheet = declaration => '<style>\nsequenceDiagram { Arrow { .filing { ' + declaration + '; } } }\n</style>\n';
const message = 'Desk -> Records <<filing>> : Inspect the sealed release';

test('an Arrow declaration keeps the source origin and applies a reusable measured caption', () => {
  const source = people + sheet('FontName mono') + message;
  const compiled = compileText(source, { sourceName: 'release.ink' });
  assert.ok(compiled.ok);
  const [graph, messageRule, snapshot] = compiled.input.styleRules;
  assert.deepEqual([graph.selector.target, graph.selector.labelPlacement], ['edge', 'adjacent']);
  assert.deepEqual(messageRule.style, { text: { font: 'mono' } });
  assert.equal(messageRule.selector.styleClass, 'filing');
  assert.deepEqual(compiled.sourceMap['styleRules.1.style.text'], { line: 4, column: 36, file: 'release.ink' });
  assert.deepEqual(snapshot.selector, { target: 'message', id: compiled.input.events[0].id });
});

test('a consumed Arrow paint error has a located actionable hint', () => {
  for (const [property, pattern] of [
    ['LineColor unknown', /Unknown style color/],
    ['FontSize 9999999999999', /signed 32-bit integer range/],
  ]) {
    const checked = validate(people + sheet(property) + message, { sourceName: 'release.ink' });
    assert.equal(checked.ok, false);
    const issue = checked.diagnostics[0];
    assert.match(issue.message, pattern);
    assert.deepEqual(issue.location, { line: 4, column: 36, file: 'release.ink' });
    assert.ok(issue.hint);
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} draws class-selected shaft paint and caption typography from the same rows`, async () => {
    const options = { renderer, metadata: false };
    const checked = validate(example);
    assert.ok(checked.ok);
    const drawing = await render(example, options);
    const [before, second, reply] = drawing.layout.rows.map(row => row.event);
    assert.equal(before.style, undefined);
    assert.deepEqual(second.style, {
      color: '#d04105', width: 3, dash: [8, 3], messageLabelAlignment: 'source',
      text: { color: '#9e3e24', bold: false, italic: true, alignment: 'left' },
    });
    assert.deepEqual([reply.from, reply.to, reply.kind], ['Records', 'Desk', 'reply']);
    assert.equal(reply.style.color, '#326b7b');
    assert.match(drawing.svg, /stroke-dasharray="8 3"/);
    assert.match(drawing.svg, /stroke="#d04105"/);
    assert.match(drawing.svg, /fill="#9e3e24"/);
    assert.equal(drawing.svg, (await render(checked.diagram, options)).svg);
  });
}
