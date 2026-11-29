import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const sample = await readFile(new URL('../examples/sequence-sections-source.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray: Request receipt';
const reply = 'Tray --> Desk: Confirm signature';
const source = (...lines) => lines.join('\n') + '\n';

for (const [opening, notation] of [['group Receipt', undefined], ['partition Receipt', 'partition']]) {
  test(`${opening} lowers else and its literal label into the ordered group`, () => {
    const input = parseSequenceText(source(opening, send, 'ELSE Record [signed copy]', reply, 'else', send, 'end'));
    const [frame] = input.events;
    assert.equal(frame.notation, notation);
    assert.deepEqual(frame.events.filter(event => event.type === 'section'), [
      { type: 'section', label: 'Record [signed copy]' }, { type: 'section', label: '' },
    ]);
    assert.equal(frame.events[3].type, 'section');
  });
}

test('a leading bracket belongs to the section caption', () => {
  const [frame] = parseSequenceText(source('partition Receipt', send, 'else [Filed]', reply, 'end')).events;
  assert.deepEqual(frame.events[1], { type: 'section', label: '[Filed]' });
});

test('else consults the innermost open group or combined fragment', () => {
  const input = parseSequenceText(source('group Outer', 'alt Ready', 'group Store', send,
    'else Signed', reply, 'end', 'else Delayed', send, 'end', 'else Filed', reply, 'end'));
  const [outer] = input.events;
  const [frame, section] = outer.events;
  assert.equal(frame.operands[1].guard, 'Delayed');
  assert.equal(frame.operands[0].events[0].events[1].type, 'section');
  assert.deepEqual(section, { type: 'section', label: 'Filed' });
});

test('an open call supports return after the visual divider', () => {
  const result = parseSequenceText(source('group Sign', 'Desk -> Tray++: Review', 'else Archive',
    'return Signed', 'end'));
  const body = result.events[0].events;
  assert.deepEqual(body.map(event => event.type), ['message', 'activate', 'section', 'message', 'deactivate']);
  assert.deepEqual([body[3].from, body[3].to, body[3].label], ['Tray', 'Desk', 'Signed']);
});

test('a receiving creation directive can cross a visual divider', () => {
  const result = parseSequenceText(source('partition Sign', 'create Tray', 'else Audit', send, 'end'));
  const body = result.events[0].events;
  assert.deepEqual(body.map(event => event.type), ['section', 'message']);
  assert.equal(body[1].lifecycle, 'create');
});

test('expanded section text keeps its physical display columns and trace', () => {
  const caption = String.raw`  else  Store\nCopy`;
  const value = source('!procedure $store()', 'group Audit', send, caption, reply, 'end', '!endprocedure', '$store()');
  const result = compileText(value, { sourceName: 'sections.ink' });
  assert.ok(result.ok);
  const path = 'events.0.events.1.label';
  const row = result.sourceMap[path + '.$display.1'];
  assert.equal(row.line, 4);
  assert.equal(row.column, caption.indexOf('Copy') + 1);
  assert.deepEqual(row.displayOrigins[0].location.expansionTrace, [{ line: 8, column: 1, file: 'sections.ink' }]);
});

test('an unowned else has the existing located syntax diagnostic', () => {
  const input = source(send, '  else Invalid', reply);
  const options = { sourceName: 'sections.ink' };
  const result = validate(input, options);
  assert.equal(result.ok, false);
  assert.deepEqual(compileText(input, options).sourceMap['events.0'], { line: 1, column: 1, file: 'sections.ink' });
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location]), [
    ['text-syntax', { line: 2, column: 3, file: 'sections.ink' }],
  ]);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the documented named and bare sections`, async () => {
    const options = { renderer, metadata: false };
    const result = await render(sample, options);
    assert.equal(result.svg, (await render(parseSequenceText(sample), options)).svg);
    const [frame] = result.layout.frames;
    assert.deepEqual(frame.guards.map(({ divider, lines }) => [divider, lines]), [
      [false, []], [true, ['[Store the signed copy]']], [true, []],
    ]);
    assert.deepEqual(result.layout.rows.map(row => row.number), [7, 8, 9]);
  });
}
