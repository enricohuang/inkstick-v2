import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'allocation.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-create-directive.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [arrow, kind] of [['->', 'sync'], ['-->', 'reply'], ['->>', 'async']]) {
  test(`create attaches to a ${kind} message and keeps its arrow kind`, () => {
    const result = compile(`create Tray\nDesk ${arrow} Tray: Allocate`);
    const input = document(result);
    assert.deepEqual(input.events, [
      { type: 'message', from: 'Desk', to: 'Tray', label: 'Allocate', kind, lifecycle: 'create' },
    ]);
    assert.deepEqual(input.participants.map(item => item.id), ['Desk', 'Tray']);
    assert.deepEqual(result.sourceMap['participants.1'], origin(1, 8));
    assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1));
    assert.deepEqual(result.sourceMap['events.0'], origin(2));
  });
}

test('a reverse arrow creates its semantic receiver on the left', () => {
  const result = compile('create Tray\nTray <-- Desk: Allocate');
  const input = document(result);
  assert.deepEqual(input.participants.map(item => item.id), ['Tray', 'Desk']);
  assert.deepEqual(input.events[0], {
    type: 'message', from: 'Desk', to: 'Tray', label: 'Allocate', kind: 'reply', lifecycle: 'create',
  });
  assert.deepEqual(result.sourceMap['events.0.from'], origin(2, 10));
  assert.deepEqual(result.sourceMap['events.0.to'], origin(2));
});

test('a plain create preserves an earlier explicit declaration and its order', () => {
  const result = compile('queue Tray\nactor Desk\nparticipant Stock\ncreate Tray\nDesk -> Tray: Allocate');
  const input = document(result);
  assert.deepEqual(input.participants.map(({ id, kind }) => [id, kind]), [
    ['Tray', 'queue'], ['Desk', 'actor'], ['Stock', 'participant'],
  ]);
  assert.deepEqual(result.sourceMap['participants.0'], origin(1));
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(4));
});

for (const [token, label] of [['"Dispatch tray"', 'Dispatch tray'], ['17', '17'], ['倉庫', '倉庫']]) {
  test(`plain create accepts participant display spelling ${token}`, () => {
    const result = compile(`create ${token}\nDesk -> ${token}: Allocate`);
    const input = document(result);
    assert.deepEqual(input.participants[1], { id: '_participant_1', kind: 'participant', label });
    assert.equal(input.events[0].to, '_participant_1');
    assert.deepEqual(result.sourceMap['participants.1'], origin(1, 8));
  });
}

test('a create target reserves an explicit generated-ID spelling before inference', () => {
  const input = document(compile('create _participant_1\n17 -> _participant_1: Handoff'));
  assert.deepEqual(input.participants.map(item => item.id), ['_participant_2', '_participant_1']);
  assert.deepEqual([input.events[0].from, input.events[0].to], ['_participant_2', '_participant_1']);
});

test('a plain create accepts an incoming boundary as the sender', () => {
  const input = document(compile('create Tray\n[-> Tray: Allocate'));
  assert.deepEqual(input.events[0], {
    type: 'message', from: { kind: 'boundary', side: 'left' }, to: 'Tray',
    label: 'Allocate', kind: 'sync', lifecycle: 'create',
  });
});

test('the name create can still act as a plain message endpoint', () => {
  const input = document(compile('create -> Desk: Start\nDesk -> create: Finish'));
  assert.deepEqual(input.events.map(({ from, to, lifecycle }) => [from, to, lifecycle]), [
    ['create', 'Desk', undefined], ['Desk', 'create', undefined],
  ]);
});

test('a page break keeps a creation pending until the first receiving message', () => {
  const result = compile('create Tray\nnewpage Fill\nDesk -> Tray: Allocate');
  assert.deepEqual(document(result).events.map(event => event.type), ['page-break', 'message']);
  assert.deepEqual(result.sourceMap['events.1.lifecycle'], origin(1));
});

test('an execution directive does not consume the pending creation', () => {
  const result = compile('create Tray\nactivate Desk\nDesk -> Tray: Allocate');
  assert.deepEqual(document(result).events.map(event => event.type), ['activate', 'message']);
  assert.deepEqual(result.sourceMap['events.1.lifecycle'], origin(1));
});

for (const [source, message, line] of [
  ['create Tray\nDesk -> Other: Allocate', 'The first message after create must be received by Tray.', 2],
  ['create Tray\nTray -> ]: Dispatch', 'The first message after create must be received by Tray.', 2],
  ['create Tray', 'A create directive has no receiving message.', 1],
  ['create Tray\ncreate Box', 'A create directive already awaits its receiving message.', 2],
  ['alt first\ncreate Tray\nelse second\nDesk -> Tray: Allocate\nend', 'A create directive has no receiving message in this operand.', 2],
]) {
  test(`pending creation diagnoses ${JSON.stringify(source)} at the authored statement`, () => {
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, origin(line));
  });
}

test('an alternative may create a participant independently of its sibling operand', () => {
  const result = compile('alt first\ncreate Tray\nDesk -> Tray: Allocate\nelse second\ncreate Tray\nDesk -> Tray: Replace\nend');
  const input = document(result);
  assert.equal(input.lifetimePolicy, undefined);
  assert.deepEqual(input.events[0].operands.map(operand => operand.events[0].lifecycle), ['create', 'create']);
  assert.deepEqual(result.sourceMap['events.0.operands.0.events.0.lifecycle'], origin(2));
  assert.deepEqual(result.sourceMap['events.0.operands.1.events.0.lifecycle'], origin(5));
});

test('an earlier use before creation selects the existing display lifetime policy', () => {
  const result = compile('Desk -> Tray: Review\ncreate Tray\nDesk -> Tray: Allocate');
  assert.equal(document(result).lifetimePolicy, 'display');
  assert.deepEqual(result.sourceMap.lifetimePolicy, origin(1, 9));
});

test('a named source envelope maps the creation and receiver separately', () => {
  const result = compile('@startuml Dispatch\n   create 17\n  Desk -> 17: Allocate\n@enduml');
  assert.equal(document(result).events[0].lifecycle, 'create');
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(2, 4));
  assert.deepEqual(result.sourceMap['events.0.to'], origin(3, 11));
});

test('an empty creation target points to the expected name', () => {
  const result = compile('create');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, origin(1, 7));
  assert.deepEqual(result.diagnostics[0].expected, ['participant ID', 'quoted name']);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the runnable creation and preserves lifecycle metadata`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.participants.map(item => item.id), ['Dispatcher', 'Inventory', 'Release']);
    assert.deepEqual([model.events[1].from, model.events[1].to, model.events[1].lifecycle], [
      'Inventory', 'Release', 'create',
    ]);
    assert.ok(result.svg.includes('Create release packet'));
  });
}
