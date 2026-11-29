import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/sequence-autonumber.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray : Check delivery';
const reply = 'Tray --> Desk : Signed receipt';
const read = lines => compileText(lines.join('\n'));
const controls = input => input.events.filter(event => event.type === 'numbering');

for (const [statement, value] of [['autonumber', true], ['autonumber off', false], ['AUTONUMBER', true]]) {
  test(`the leading ${statement} preserves the diagram flag`, () => {
    const result = read(['participant Desk', 'participant Tray', statement, send]);
    assert.equal(result.ok, true);
    assert.equal(result.input.numbering, value);
    assert.deepEqual(controls(result.input), []);
    assert.deepEqual(result.sourceMap.numbering, { line: 3, column: 1 });
  });
}

test('a repeated switch is an event following the initial flag', () => {
  const result = read(['autonumber', 'autonumber', send, 'autonumber off', reply]);
  assert.equal(result.ok, true);
  assert.equal(result.input.numbering, true);
  assert.deepEqual(controls(result.input), [
    { type: 'numbering', action: 'start' }, { type: 'numbering', action: 'stop' },
  ]);
});

test('a start after the first message keeps that message plain', async () => {
  const drawing = await render([send, 'autonumber', reply].join('\n'));
  assert.deepEqual(drawing.layout.rows.map(row => row.number), [undefined, 1]);
});

test('the compact parser retains exact start text and both argument locations', () => {
  const result = read(['sequence', '   autonumber   003.2:1  0', send]);
  assert.equal(result.ok, true);
  assert.deepEqual(controls(result.input), [{ type: 'numbering', action: 'start', start: '003.2:1', increment: 0 }]);
  assert.deepEqual(result.sourceMap['events.0.start'], { line: 2, column: 17 });
  assert.deepEqual(result.sourceMap['events.0.increment'], { line: 2, column: 26 });
});

test('mixed-case stop, resume and field names lower before display', async () => {
  const result = await render(['AUTONUMBER 3.4', send, 'autonumber StOp', reply, 'autonumber INC b', 'autonumber rEsUmE 3', send, reply].join('\n'));
  assert.deepEqual(result.layout.rows.map(row => row.number), ['3.4', undefined, '3.6', '3.9']);
});

test('a nested control is an operand event and never initializes the diagram flag', () => {
  const result = read(['alt Accepted', '  autonumber', send, 'else Wait', reply, 'end']);
  assert.equal(result.ok, true);
  assert.equal(result.input.numbering, undefined);
  assert.deepEqual(result.input.events[0].operands[0].events[0], { type: 'numbering', action: 'start' });
  assert.deepEqual(result.sourceMap['events.0.operands.0.events.0'], { line: 2, column: 3 });
});

test('a logical page continues the current field counter', async () => {
  const drawing = await render(['autonumber 1.9', send, 'newpage Receipt', 'autonumber inc A', reply].join('\n'));
  assert.equal(drawing.pageExports.logicalCount, 2);
  assert.deepEqual(drawing.layout.rows.filter(row => row.event.type === 'message').map(row => row.number), ['1.9', '2.1']);
});

test('message endpoints with the command name still resolve as participants', () => {
  const result = read(['participant autonumber', 'autonumber -> Desk : Mark', 'Desk -> autonumber : Sign']);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.events.map(event => [event.type, event.from, event.to]), [
    ['message', 'autonumber', 'Desk'], ['message', 'Desk', 'autonumber'],
  ]);
});

test('expanded counters refer to their physical argument and retain the call site', () => {
  const result = compileText(['!procedure $counter($start)', '  autonumber $start 2', '!endprocedure', '$counter("2.4")', send].join('\n'), {
    sourceName: 'parcel.ink',
  });
  assert.equal(result.ok, true);
  const origin = result.sourceMap['events.0.start'];
  assert.deepEqual([origin.line, origin.column, origin.file], [2, 14, 'parcel.ink']);
  assert.deepEqual(origin.expansionTrace, [{ line: 4, column: 1, file: 'parcel.ink' }]);
});

for (const [statement, outcome, column] of [
  ['  autonumber invalid', 'text-syntax', 14], ['  autonumber 3.1 invalid', 'text-syntax', 18],
  ['  autonumber resume 9007199254740992', 'text-syntax', 21], ['  autonumber inc C', 'text-unsupported', 18],
  ['  autonumber inc', 'text-syntax', 17], ['  autonumber stop more', 'text-syntax', 19],
  ['  autonumber 3 2 unquoted', 'text-syntax', 18],
]) {
  test(`${statement.trim()} reports its offending argument`, () => {
    const result = read([statement, send]);
    assert.equal(result.ok, false);
    assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]), [[outcome, { line: 1, column }]]);
    assert.ok(result.diagnostics[0].hint);
  });
}

for (const [lines, expected] of [
  [['  autonumber resume 2', send], ['numbering-context', 'events.0', 1, 3]],
  [['autonumber 3', '    autonumber inc B', send], ['numbering-field', 'events.1.field', 2, 20]],
]) {
  test(`${expected[0]} refers to the authored control`, () => {
    const result = validate(lines.join('\n'));
    assert.equal(result.ok, false);
    assert.deepEqual(result.diagnostics.map(row => [row.code, row.path, row.location.line, row.location.column]), [expected]);
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} displays the documented compact counters without control rows`, async () => {
    const result = await render(fixture, { renderer });
    assert.deepEqual(result.layout.rows.map(row => row.numberLabel), ['2.4:8', '3.1:1', undefined, '3.2:1', '3.2:4']);
  });
}
