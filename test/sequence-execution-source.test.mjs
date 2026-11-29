import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const file = 'executions.ink';
const compile = source => compileText(source, { sourceName: file });
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}
const example = await readFile(new URL('../examples/sequence-execution-source.ink', import.meta.url), 'utf8');

test('execution directives lower to the canonical events at authored locations', () => {
  const result = compile('Desk -> Register: Check\n  activate Register\nRegister --> Desk: Done\n  deactivate Register');
  const { events } = model(result);
  assert.deepEqual(events.filter(event => event.type !== 'message'), [
    { type: 'activate', participant: 'Register' }, { type: 'deactivate', participant: 'Register' },
  ]);
  assert.deepEqual(result.sourceMap['events.1.participant'], { file, line: 2, column: 12 });
  assert.deepEqual(result.sourceMap['events.3.participant'], { file, line: 4, column: 14 });
});

test('the first execution statement can introduce its participant', () => {
  const result = compile('  activate Courier\nparticipant Courier');
  const input = model(result);
  assert.deepEqual(input.participants, [{ id: 'Courier', kind: 'participant' }]);
  assert.deepEqual(input.events, [{ type: 'activate', participant: 'Courier' }]);
  assert.deepEqual(result.sourceMap['participants.0'], { file, line: 1, column: 12 });
});

test('quoted execution targets keep both a stable alias and a formatted caption', () => {
  const input = model(compile('activate "Packing\\ndesk"\nparticipant _participant_1\ndeactivate "Packing\\ndesk"'));
  assert.equal(input.participants[0].label, 'Packing\ndesk');
  assert.deepEqual(input.events.map(event => event.participant), ['_participant_2', '_participant_2']);
});

test('bare compact execution names reserve canonical IDs before generated ones', () => {
  const input = model(compile('activate Loading.desk\nACTIVATE _participant_1\nDEACTIVATE Loading.desk'));
  assert.deepEqual(input.participants.map(({ id, label }) => [id, label]), [
    ['_participant_2', 'Loading.desk'], ['_participant_1', undefined],
  ]);
  assert.deepEqual(input.events.map(event => event.participant), ['_participant_2', '_participant_1', '_participant_2']);
});

test('unmatched deactivate retains the participant and a source warning without a model event', () => {
  const result = compile('Desk -> Register: Check\n  deactivate Courier');
  const input = model(result);
  assert.deepEqual(input.participants.map(participant => participant.id), ['Desk', 'Register', 'Courier']);
  assert.equal(input.events.length, 1);
  assert.deepEqual(result.diagnostics.map(({ code, location, severity }) => ({ code, location, severity })), [
    { code: 'sequence-execution-noop', location: { file, line: 2, column: 3 }, severity: 'warning' },
  ]);
});

test('a balanced operand uses the canonical branch-local policy', () => {
  const input = model(compile('participant Register\nopt Accepted\nactivate Register\ndeactivate Register\nend'));
  assert.equal(input.executionOrder, undefined);
  assert.deepEqual(input.events[0].operands[0].events.map(event => event.type), ['activate', 'deactivate']);
});

test('a span across operands selects display order and retains the frame origin', () => {
  const source = 'participant Register\nalt Accepted\nactivate Register\nelse Filed\ndeactivate Register\nend';
  const result = compile(source);
  const input = model(result);
  assert.equal(input.executionOrder, 'display');
  assert.ok(validate(source).ok);
  assert.deepEqual(result.sourceMap.executionOrder, { file, line: 2, column: 1 });
  assert.equal(result.diagnostics[0].code, 'sequence-display-executions');
  assert.equal(input.events[0].operands[1].events[0].type, 'deactivate');
});

test('a nested unbalanced operand uses its outermost fragment for the display origin', () => {
  const result = compile('participant Register\nopt Accepted\nopt Verified\nactivate Register\nend\ndeactivate Register\nend');
  assert.equal(model(result).executionOrder, 'display');
  assert.deepEqual(result.sourceMap.executionOrder, { file, line: 2, column: 1 });
});

test('an activation in a displayed operand can remain open at the bottom', () => {
  const source = 'participant Register\nopt Accepted\nactivate Register\nend';
  const result = validate(source);
  assert.ok(result.ok);
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['sequence-display-executions', 'open-activation']);
});

test('opening and closing the same number of spans keeps a balanced operand', () => {
  const source = 'activate Register\nopt Accepted\ndeactivate Register\nactivate Register\nend\ndeactivate Register';
  assert.equal(model(compile(source)).executionOrder, undefined);
});

test('a new page can carry an execution through to its close', () => {
  const input = model(compile('Desk -> Register: Check\nactivate Register\nnewpage Filed\nRegister --> Desk: Done\ndeactivate Register'));
  assert.deepEqual(input.events.map(event => event.type), ['message', 'activate', 'page-break', 'message', 'deactivate']);
  assert.equal(input.executionOrder, undefined);
});

test('execution directives leave the preceding message available to a side note', () => {
  const input = model(compile('Register <- Desk: Check\nactivate Register\nnote right: Review\ndeactivate Register'));
  assert.deepEqual(input.events[2].over, ['Desk', 'Register']);
});

for (const [statement, column, message] of [
  ['activate', 9, 'Expected a participant ID or a double-quoted name.'],
  ['activate ""', 10, 'Participant names cannot be empty.'],
  ['deactivate "Unfinished', 12, 'Unclosed quoted name.'],
  ['deactivate Courier #Blue', 20, 'Unexpected text "#Blue".'],
]) {
  test(`execution statement diagnostic ${message}`, () => {
    const result = compile(statement);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column });
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} measures nested execution spans from the adjacent message rows`, async () => {
    const { layout } = await render(example, { renderer });
    const [outer, inner] = layout.executions;
    assert.equal(layout.executions.length, 2);
    assert.deepEqual([outer.participant, inner.participant], ['Register', 'Register']);
    assert.deepEqual([outer.depth, inner.depth], [0, 1]);
    assert.ok(outer.start < inner.start && inner.start < inner.end && inner.end < outer.end);
  });
}
