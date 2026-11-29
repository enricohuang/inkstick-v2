import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'typed-create.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-typed-create.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const kind of ['participant', 'actor', 'boundary', 'control', 'entity', 'database', 'collections', 'queue']) {
  test(`a shape-led create reserves a ${kind} for its receiving message`, () => {
    const result = compile(`create ${kind} Gate\nDesk -> Gate: Assign`);
    const input = document(result);
    assert.deepEqual(input.participants, [
      { id: 'Desk', kind: 'participant' }, { id: 'Gate', kind },
    ]);
    assert.deepEqual(input.events[0], {
      type: 'message', from: 'Desk', to: 'Gate', kind: 'sync', label: 'Assign', lifecycle: 'create',
    });
    assert.deepEqual(result.sourceMap['participants.1'], origin(1, 'create '.length + kind.length + 2));
    assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1));
  });
}

test('a qualified alias resolves at the alias token while its caption has a separate origin', () => {
  const statement = 'create database "Inventory store" as stock.db';
  const result = compile(statement + '\nDesk -> stock.db: Assign');
  const input = document(result);
  assert.deepEqual(input.participants[1], { id: '_participant_1', kind: 'database', label: 'Inventory store' });
  assert.equal(input.events[0].to, '_participant_1');
  assert.deepEqual(result.sourceMap['participants.1'], origin(1, statement.indexOf('stock.db') + 1));
  assert.deepEqual(result.sourceMap['participants.1.label'], origin(1, statement.indexOf('Inventory') + 1));
});

test('a numeric alias keeps its explicit caption when created by a reverse arrow', () => {
  const result = compile('create queue 17 as "Release tray"\n17 <-- Desk: Assign');
  const input = document(result);
  assert.deepEqual(input.participants[0], { id: '_participant_1', kind: 'queue', label: 'Release tray' });
  assert.deepEqual([input.events[0].from, input.events[0].to, input.events[0].lifecycle],
    ['Desk', '_participant_1', 'create']);
});

test('a shape-led create preserves the first presentation and moves the existing roster entry', () => {
  const result = compile('queue Gate\nparticipant Desk\ncreate queue Gate\nDesk -> Gate: Assign');
  const input = document(result);
  assert.deepEqual(input.participants.map(({ id, kind }) => [id, kind]), [['Desk', 'participant'], ['Gate', 'queue']]);
  assert.equal(input.events[0].lifecycle, undefined);
  assert.deepEqual(result.sourceMap['participants.1'], origin(1));
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]), [['sequence-create-ignored', origin(3)]]);

  const numeric = compile('queue "Caption" as 17\nparticipant Desk\ncreate queue 17\nDesk -> 17: Assign');
  assert.deepEqual(document(numeric).participants[1], { id: '_participant_1', kind: 'queue', label: 'Caption' });
  assert.deepEqual(numeric.diagnostics.map(row => row.code), ['sequence-create-ignored']);
});

test('repeated typed creation distinguishes changed fields from the retained lifetime', () => {
  const row = 'create queue "Second" as Gate';
  const result = compile('participant Gate\nparticipant Desk\n' + row + '\nDesk -> Gate: Assign');
  const input = document(result);
  assert.deepEqual(input.participants[1], { id: 'Gate', kind: 'participant' });
  assert.deepEqual(result.diagnostics.map(entry => [entry.code, entry.location]), [
    ['sequence-redeclaration-ignored', origin(3, row.lastIndexOf('Gate') + 1)],
    ['sequence-create-ignored', origin(3)],
  ]);
  assert.equal(result.diagnostics[0].message, 'The first declaration of Gate retains its label, kind.');
});

test('a reuse warning leaves an unrelated pending creation available', () => {
  const result = compile('create Tray\nparticipant Desk\ncreate queue Desk\nDesk -> Tray: Assign');
  assert.equal(document(result).events[0].lifecycle, 'create');
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1));
  assert.ok(result.diagnostics.some(row => row.code === 'sequence-create-ignored'));
});

test('one pending creation rejects a second request for a new typed participant', () => {
  const result = compile('create Tray\ncreate queue Slot\nDesk -> Slot: Assign');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, origin(2));
  assert.match(result.diagnostics[0].message, /already awaits its receiving message/);
});

test('shape-led creation uses the same declaration modifiers and origins', () => {
  const statement = 'create entity Unit <<(U,blue)reviewed>> order 4 [[guide]]';
  const result = compile(statement + '\nDesk -> Unit: Assign');
  assert.deepEqual(document(result).participants[1], {
    id: 'Unit', kind: 'entity', stereotypes: ['reviewed'], order: 4,
    spot: { label: 'U', color: '#0000ff' }, link: { href: 'guide' },
  });
  assert.deepEqual(result.sourceMap['participants.1.order'], origin(1, statement.indexOf('order') + 1));
  assert.deepEqual(result.sourceMap['participants.1.link'], origin(1, statement.indexOf('[[') + 1));
  assert.equal(document(result).events[0].lifecycle, 'create');
});

test('a role word at the end of a plain create remains a participant identity', () => {
  const result = compile('create queue\nDesk -> queue: Assign');
  assert.deepEqual(document(result).participants[1], { id: 'queue', kind: 'participant' });
});

test('a typed creation without its receiver points to the directive', () => {
  const result = compile('create queue Gate');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, origin(1));
  assert.match(result.diagnostics[0].message, /no receiving message/);
});

test('an unclosed typed caption points to its opening quote', () => {
  const statement = 'create database "Open site';
  const result = compile(statement + '\nDesk -> Site: Assign');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, origin(1, statement.indexOf('"') + 1));
  assert.equal(result.diagnostics[0].message, 'Unclosed quoted name.');
});

test('a second quoted token is diagnosed as an invalid alias', () => {
  const statement = 'create participant "Caption" as "Name"';
  const result = compile(statement + '\nDesk -> Name: Assign');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, origin(1, statement.indexOf('"Name"') + 1));
  assert.equal(result.diagnostics[0].message, 'Use an unquoted stable ID as the alias.');
});

test('an explicit subsequent declaration keeps the type reserved on first creation', () => {
  const result = compile('create queue Gate\nentity Gate\nDesk -> Gate: Assign');
  assert.deepEqual(document(result).participants.map(({ id, kind }) => [id, kind]),
    [['Gate', 'queue'], ['Desk', 'participant']]);
  assert.equal(result.diagnostics[0].message, 'The first declaration of Gate retains its kind.');
});

test('a typed boundary receiver can be created by an external message', () => {
  const input = document(compile('CREATE BOUNDARY Gate\n[-> Gate: Allocate'));
  assert.deepEqual(input.participants, [{ id: 'Gate', kind: 'boundary' }]);
  assert.deepEqual(input.events[0].from, { kind: 'boundary', side: 'left' });
  assert.equal(input.events[0].lifecycle, 'create');
});

test('the declaration origin remains on an indented alias with a left-facing message', () => {
  const statement = '   create collections "Reviewed stock" as Cargo';
  const result = compile(statement + '\n  Cargo <- Desk: Assign');
  assert.deepEqual(document(result).participants[0], { id: 'Cargo', kind: 'collections', label: 'Reviewed stock' });
  assert.deepEqual(result.sourceMap['participants.0'], origin(1, statement.indexOf('Cargo') + 1));
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1, 4));
});

for (const renderer of rendererNames) {
  test(`${renderer} preserves the two created participant shapes in the runnable example`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.participants.slice(2).map(({ id, kind }) => [id, kind]),
      [['Tray', 'queue'], ['Register', 'database']]);
    assert.deepEqual(model.events.slice(1, 3).map(({ to, lifecycle }) => [to, lifecycle]),
      [['Tray', 'create'], ['Register', 'create']]);
    assert.ok(result.svg.includes('Open a dispatch entry'));
  });
}
