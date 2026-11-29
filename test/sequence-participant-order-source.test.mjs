import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'ordering.ink';
const compile = source => compileText(source, { sourceName: file });
const example = await readFile(new URL('../examples/sequence-participant-order-source.ink', import.meta.url), 'utf8');
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [value, amount] of [['18', 18], ['-3', -3], ['01', 1]]) {
  test(`reads the source order ${value} and locates its modifier`, () => {
    const source = `  participant Desk order ${value}`;
    const result = compile(source);
    assert.equal(model(result).participants[0].order, amount);
    assert.deepEqual(result.sourceMap['participants.0.order'], { file, line: 1, column: source.indexOf('order') + 1 });
  });
}

test('quoted captions and reverse aliases admit a separate order modifier', () => {
  const input = model(compile('participant "Dispatch order" as Desk order 5\nactor Register as "Register order" ORDER 3'));
  assert.deepEqual(input.participants.map(({ id, label, kind, order }) => [id, label, kind, order]), [
    ['Desk', 'Dispatch order', 'participant', 5], ['Register', 'Register order', 'actor', 3],
  ]);
});

test('a participant order precedes its optional attached hyperlink', () => {
  const source = 'participant Desk order -2[[manual{Assembly guide}]]';
  const result = compile(source);
  assert.deepEqual(model(result).participants[0], {
    id: 'Desk', kind: 'participant', order: -2, link: { href: 'manual', tooltip: 'Assembly guide' },
  });
  assert.deepEqual(result.sourceMap['participants.0.order'], { file, line: 1, column: source.indexOf('order') + 1 });
  assert.deepEqual(result.sourceMap['participants.0.link'], { file, line: 1, column: source.indexOf('[[') + 1 });
});

test('order-like text within a quoted caption stays literal', () => {
  const input = model(compile('participant "Shift order 2" as Desk'));
  assert.equal(input.participants[0].label, 'Shift order 2');
  assert.equal(input.participants[0].order, undefined);
});

test('a repeated declaration retains the original order and moves the roster entry', () => {
  const result = compile('participant Desk order 5\nparticipant Register order 5\n  participant Desk order 7');
  const input = model(result);
  assert.deepEqual(input.participants.map(({ id, order }) => [id, order]), [['Register', 5], ['Desk', 5]]);
  assert.equal(result.diagnostics[0].message, 'The first declaration of Desk retains its order.');
  assert.deepEqual(result.sourceMap['participants.1.order'], { file, line: 1, column: 18 });
  assert.deepEqual(result.diagnostics[0].location, { file, line: 3, column: 3 });
});

test('a message can establish an unranked participant before a later declaration', () => {
  const result = compile('Desk -> Register: Receive\nparticipant Desk order 7');
  const input = model(result);
  assert.deepEqual(input.participants.map(({ id, order }) => [id, order]), [['Register', undefined], ['Desk', undefined]]);
  assert.equal(result.diagnostics[0].message, 'The first declaration of Desk retains its order.');
});

test('a repeated declaration with the same order keeps the first source token', () => {
  const result = compile('participant Desk order 8\nparticipant Desk order 8');
  assert.equal(model(result).participants[0].order, 8);
  assert.deepEqual(result.diagnostics, []);
  assert.deepEqual(result.sourceMap['participants.0.order'], { file, line: 1, column: 18 });
});

test('the largest signed ranks lower exactly', () => {
  const input = model(compile('participant Desk order 2147483647\nparticipant Register order -2147483647'));
  assert.deepEqual(input.participants.map(participant => participant.order), [2147483647, -2147483647]);
});

for (const [suffix, token, message] of [
  ['order', '', 'Participant order requires a signed integer.'],
  ['order +2', '+2', 'Participant order requires a signed integer.'],
  ['order 2.5', '2.5', 'Participant order requires a signed integer.'],
  ['order 2147483648', '2147483648', 'Participant order is outside the supported integer range.'],
  ['order 3 extra', 'extra', 'Unexpected text "extra".'],
  ['[[manual]] order 3', 'order', 'Participant order must precede its element link.'],
]) {
  test(`locates the ordering error for ${suffix}`, () => {
    const source = `  participant Desk ${suffix}`;
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: (token ? source.lastIndexOf(token) : source.length) + 1 });
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} displays ordered source participants and keeps the sender identity`, async () => {
    const { layout, svg } = await render(example, { renderer, metadata: true });
    assert.deepEqual(layout.lifelines.map(line => line.participant.id), ['Register', 'Archive', 'Desk']);
    assert.deepEqual(layout.rows.map(row => [row.event.from, row.event.to]), [['Desk', 'Register'], ['Register', 'Desk']]);
    assert.deepEqual(extractDiagramMetadata(svg).model.participants.map(participant => participant.order), [30, 20, 10]);
  });
}
