import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-arrow-options.ink', import.meta.url), 'utf8');
const prefix = 'participant Desk\nparticipant Tray\n';
const options = { sourceName: 'receipt.ink' };

test('shaft options retain the actual dashed sort and apply the final matching paint', () => {
  const body = '  Desk <-[#red,dotted,#0000FF]- Tray: Return the receipt';
  const compiled = compileText(prefix + body, options);
  assert.equal(compiled.ok, true);
  const [message] = compiled.input.events;
  assert.deepEqual([message.from, message.to, message.kind], ['Tray', 'Desk', 'reply']);
  assert.deepEqual(message.style, { color: '#0000FF', line: 'dashed' });
  for (const [field, token] of [['color', '#0000FF'], ['line', 'dotted']]) {
    assert.deepEqual(compiled.sourceMap[`events.0.style.${field}`], { line: 3, column: body.indexOf(token) + 1, file: 'receipt.ink' });
  }
});

test('message options keep two heads and decorations on one directed message', () => {
  const [message] = parseSequenceText(`${prefix}Desk o<<-[#teal]->>x Tray: Review`).events;
  assert.equal(message.kind, 'async');
  assert.deepEqual(message.notation, {
    sourceHead: { shape: 'open' }, targetHead: { shape: 'open' }, sourceDecoration: 'circle', targetDecoration: 'cross', line: 'dashed',
  });
  assert.deepEqual(message.style, { color: '#008080' });
});

test('a message stroke and a shortcut activation fill retain separate origins', () => {
  const body = 'Desk -[#blue]> Tray ++ #gold: File the receipt';
  const compiled = compileText(prefix + body, options);
  assert.equal(compiled.ok, true);
  const [message, effect] = compiled.input.events;
  assert.deepEqual(message.style, { color: '#0000ff' });
  assert.deepEqual(effect.style, { background: '#ffd700', fill: 'solid' });
  assert.equal(compiled.sourceMap['events.0.style.color'].column, body.indexOf('#blue') + 1);
  assert.equal(compiled.sourceMap['events.1.style.background'].column, body.indexOf('#gold') + 1);
});

test('a compact bold option warns at its own token and leaves the pen width implicit', () => {
  const body = 'Desk -[#red,bold]> Tray: Review';
  const result = validate(prefix + body, options);
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.events[0].style, { color: '#ff0000' });
  assert.deepEqual(result.diagnostics.map(item => [item.severity, item.code, item.location.column]),
    [['warning', 'sequence-arrow-noop', body.indexOf('bold') + 1]]);
});

test('an option before the shaft selects the Sequence reader with inferred participants', () => {
  const parsed = compileText('Desk [#red]-> Tray: Review', options);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.input.type, 'sequence');
  assert.deepEqual(parsed.input.events[0].style, { color: '#ff0000' });
});

for (const [arrow, token, code, message] of [
  ['-[#localink]>', '#localink', 'text-unsupported', /is not implemented/],
  ['-[#red,thickness=2]>', 'thickness', 'text-syntax', /Invalid sequence arrow option/],
  ['-[#red>', '[', 'text-syntax', /Unclosed arrow options/],
  ['- [#red] ->', '-', 'text-syntax', /Malformed message arrow/],
]) {
  test(`invalid sequence paint ${arrow} points at its authored token`, () => {
    const body = 'Desk ' + arrow + ' Tray: Review';
    const result = validate(prefix + body, options);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].location.column, body.indexOf(token) + 1);
    assert.match(result.diagnostics[0].message, message);
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} renders compact arrow colors and visibility from their canonical message`, async () => {
    const settings = { renderer, metadata: false };
    const model = parseSequenceText(example);
    assert.deepEqual(model.events[2].style, { hidden: true });
    const drawing = await render(example, settings);
    assert.equal(drawing.svg, (await render(model, settings)).svg);
    assert.match(drawing.svg, /#287D8E/);
    assert.match(drawing.svg, /#7166A1/);
    assert.doesNotMatch(drawing.svg, /Wait for authorization/);
    assert.equal(drawing.layout.rows.length, 4);
  });
}
