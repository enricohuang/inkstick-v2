import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseDiagram, render, rendererNames, validate } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/sequence-autonumber-formats.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray : Check delivery';
const reply = 'Tray --> Desk : Signed receipt';
const read = (lines, options) => compileText(lines.join('\n'), options);
const numberLabels = rendering => rendering.layout.rows.filter(row => row.event.type === 'message').map(row => row.numberLabel);

for (const [statement, fields, label] of [
  ['autonumber "[000]"', { format: '[000]' }, '[001]'],
  ['autonumber 7 "[000]"', { start: '7', format: '[000]' }, '[007]'],
  ['autonumber 7 2 "[000]"', { start: '7', increment: 2, format: '[000]' }, '[007]'],
  ['autonumber ""', { format: '' }, '1'],
  ['autonumber 7.5 "[000]"', { start: '7.5', format: '[000]' }, '7.5'],
  [String.raw`autonumber 4 "Code \"{}\" [000]"`, { start: '4', format: 'Code "{}" [000]' }, 'Code "{}" [004]'],
  [`autonumber 4 "000' o''clock'"`, { start: '4', format: "000' o''clock'" }, "004 o'clock"],
]) {
  test(`${statement} preserves canonical format fields and renders ${label}`, async () => {
    const result = read([statement, send]);
    assert.equal(result.ok, true);
    assert.deepEqual(result.input.events[0], { type: 'numbering', action: 'start', ...fields });
    assert.deepEqual(numberLabels(await render(result.input)), [label]);
  });
}

test('a resumed format replaces the prefix, and an unformatted restart clears it', async () => {
  const source = ['autonumber 7 2 "[00]"', send, 'autonumber stop', send,
    'autonumber resume 3 "(000)"', reply, send, 'autonumber 2', reply].join('\n');
  assert.deepEqual(numberLabels(await render(source)), ['[07]', undefined, '(009)', '(012)', '2']);
});

test('a decoded numeral escape keeps the physical first column of the escape', () => {
  const line = String.raw`  autonumber 4 "\u0041[000]"`;
  const result = read([line, send], { sourceName: 'receipts.ink' });
  assert.equal(result.ok, true);
  const quote = line.indexOf('"') + 1;
  const token = result.sourceMap['events.0.format'];
  assert.deepEqual(token, { line: 1, column: quote, file: 'receipts.ink' });
  const display = result.sourceMap['events.0.format.$display.0'];
  const first = quote + 1;
  assert.deepEqual(display.displayColumns, [first, first + 6, first + 7, first + 8, first + 9, first + 10]);
  assert.deepEqual(display.displayOrigins.map(span => span.location.column), display.displayColumns);
});

test('the format display retains separate rows for LF and CRLF escapes', () => {
  const line = String.raw`autonumber 4 "'A'\n000\r\n'Z'"`;
  const result = read([line, send], { sourceName: 'receipts.ink' });
  assert.equal(result.ok, true);
  assert.equal(result.input.events[0].format, "'A'\n000\r\n'Z'");
  assert.deepEqual([0, 1, 2].map(row => result.sourceMap[`events.0.format.$display.${row}`].column),
    ["'A'", '000', "'Z'"].map(value => line.indexOf(value) + 1));
  assert.equal(result.sourceMap['events.0.format.$display.3'], undefined);
});

test('preprocessing preserves the expansion trace for a decoded affix', () => {
  const body = '  autonumber $start "[00]"';
  const result = read(['!procedure $counter($start)', body, '!endprocedure', '$counter(7)', send], { sourceName: 'receipts.ink' });
  assert.equal(result.ok, true);
  const display = result.sourceMap['events.0.format.$display.0'];
  assert.equal(display.line, 2);
  assert.equal(display.column, body.indexOf('[') + 1);
  assert.deepEqual(display.displayOrigins[0].location.expansionTrace, [{ line: 4, column: 1, file: 'receipts.ink' }]);
});

test('a quoted format keeps token and display spans in a host document envelope', () => {
  const result = read(['Example', '// @startuml', '// autonumber "[000]"', '// ' + send, '// @enduml']);
  assert.equal(result.ok, true);
  const display = result.sourceMap['events.0.format.$display.0'];
  assert.deepEqual(display.displayOrigins[0].location, { line: 3, column: 16 });
});

for (const [line, problem, token, code = 'text-syntax'] of [
  ['  autonumber "[000]', 'Unclosed number format.', '"'],
  [String.raw`  autonumber "00\q"`, 'Invalid quoted number format.', '"'],
  ['  autonumber "[000]"oops', 'Numbering arguments need spaces between them.', 'oops'],
  ['  autonumber 5 2 "[000]" 4', 'Unexpected numbering argument.', '4'],
  ['  autonumber inc "B"', 'autonumber inc expects A or B.', '"', 'text-unsupported'],
  ['  autonumber stop "[000]"', 'Unexpected numbering argument.', '"'],
  ['  autonumber 3 "0#"', 'Optional integer digits must precede mandatory digits; optional fraction digits must follow them.', '"'],
  [`  autonumber "'Ticket 00"`, 'Unclosed single-quoted literal in the number format.', '"'],
]) {
  test(`invalid compact format ${line.trim()} reports its physical argument`, () => {
    const result = read([line, send]);
    assert.equal(result.ok, false);
    const [first] = result.diagnostics;
    assert.deepEqual([first.code, first.message, first.location], [code, problem, { line: 1, column: line.indexOf(token) + 1 }]);
  });
}

test('a formatted resume still requires a start before rendering', () => {
  const result = validate('autonumber resume "[00]"\n' + send);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.path, row.location.column]), [['numbering-context', 'events.0', 1]]);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the same fixed labels from the runnable source and the canonical model`, async () => {
    const options = { renderer, metadata: false };
    const result = await render(fixture, options);
    assert.deepEqual(numberLabels(result), ['[R015]', '[R017]', undefined, '(019.00)', '(022.00)']);
    const model = parseDiagram(fixture);
    assert.equal(result.svg, (await render(model, options)).svg);
  });
}
