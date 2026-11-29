import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'decorated-create.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-created-aliases.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [header, identity, id, label] of [
  ['"Release tray" as Tray', 'Tray', 'Tray', 'Release tray'],
  ['Tray as "Release tray"', 'Tray', 'Tray', 'Release tray'],
  ['17 as "Release tray"', '17', '_participant_1', 'Release tray'],
  ['Label as port.1', 'port.1', '_participant_1', 'Label'],
]) {
  test(`untyped create keeps the caption and identity from ${header}`, () => {
    const result = compile(`create ${header}\nDesk -> ${identity}: Assign`);
    const input = document(result);
    assert.deepEqual(input.participants[1], { id, kind: 'participant', label });
    assert.deepEqual(input.events[0], {
      type: 'message', from: 'Desk', to: id, label: 'Assign', kind: 'sync', lifecycle: 'create',
    });
    assert.deepEqual(result.sourceMap['participants.1'], origin(1, 'create '.length + header.indexOf(identity) + 1));
    assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1));
  });
}

for (const [tail, fields] of [
  [' <<allocated>>', { stereotypes: ['allocated'] }],
  [' <<(Q,blue)allocated>>', { spot: { label: 'Q', color: '#0000ff' }, stereotypes: ['allocated'] }],
  [' order 7', { order: 7 }],
  [' order -1 [[guide]]', { order: -1, link: { href: 'guide' } }],
  [' [[guide]]', { link: { href: 'guide' } }],
  ['<<ready>>', { stereotypes: ['ready'] }],
]) {
  test(`untyped create reuses participant modifier ${tail.trim()}`, () => {
    const result = compile(`create 17${tail}\nDesk -> 17: Assign`);
    assert.deepEqual(document(result).participants[1], {
      id: '_participant_1', kind: 'participant', label: '17', ...fields,
    });
    assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1));
  });
}

test('a URL-only create retains an earlier link and attaches the receiving lifecycle', () => {
  const result = compile('participant Gate [[old-guide]]\nparticipant Desk\ncreate Gate [[new-guide]]\nDesk -> Gate: Assign');
  const input = document(result);
  assert.deepEqual(input.participants[0], { id: 'Gate', kind: 'participant', link: { href: 'old-guide' } });
  assert.equal(input.events[0].lifecycle, 'create');
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]), [['sequence-redeclaration-ignored', origin(3, 8)]]);
});

test('repeating an identical URL retains both presentation and the create action', () => {
  const result = compile('participant Gate [[guide]]\nparticipant Desk\ncreate Gate [[guide]]\nDesk -> Gate: Assign');
  assert.equal(document(result).events[0].lifecycle, 'create');
  assert.deepEqual(result.diagnostics, []);
});

for (const [prior, create, field] of [
  ['participant "Original" as Gate', 'create "Replacement" as Gate', 'label'],
  ['participant Gate', 'create Gate <<ready>>', 'stereotypes'],
  ['participant Gate order 4', 'create Gate order 5', 'order'],
]) {
  test(`an existing participant retains the first ${field} and previous creation state`, () => {
    const result = compile(`${prior}\nparticipant Desk\n${create}\nDesk -> Gate: Assign`);
    const input = document(result);
    assert.deepEqual(input.participants.map(row => row.id), ['Desk', 'Gate']);
    assert.equal(input.events[0].lifecycle, undefined);
    assert.equal(result.diagnostics[0].message, `The first declaration of Gate retains its ${field}.`);
    assert.deepEqual(result.diagnostics.map(row => row.code), ['sequence-redeclaration-ignored', 'sequence-create-ignored']);
  });
}

test('a plain quoted identity can warn about an earlier label and still create', () => {
  const result = compile('participant "Preferred" as Gate\nparticipant Desk\ncreate "Gate"\nDesk -> Gate: Assign');
  const input = document(result);
  assert.equal(input.participants[0].label, 'Preferred');
  assert.equal(input.events[0].lifecycle, 'create');
  assert.deepEqual(result.diagnostics.map(row => row.code), ['sequence-redeclaration-ignored']);
});

test('a URL directive still updates the first attached element URL', () => {
  const result = compile('create Gate [[one]]\nurl of Gate is [[two]]\nDesk -> Gate: Assign');
  const input = document(result);
  assert.deepEqual(input.participants[1].link, { href: 'two' });
  assert.equal(input.events[0].lifecycle, 'create');
});

test('the first bare numeric spelling does not replace an explicit earlier caption', () => {
  const result = compile('queue "Caption" as 17\nparticipant Desk\ncreate 17\nDesk -> 17: Assign');
  assert.deepEqual(document(result).participants[0], { id: '_participant_1', kind: 'queue', label: 'Caption' });
  assert.equal(document(result).events[0].lifecycle, 'create');
  assert.deepEqual(result.diagnostics, []);
});

test('an order modifier must precede a create element URL', () => {
  const statement = 'create Gate [[one]] order 2';
  const result = compile(statement + '\nDesk -> Gate: Assign');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Participant order must precede its element link.');
  assert.deepEqual(result.diagnostics[0].location, origin(1, statement.indexOf('order') + 1));
});

test('an untyped create still needs a single receiving message', () => {
  const result = compile('create Gate <<ready>>\nGate ->]: Dispatch');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'The first message after create must be received by Gate.');
  assert.deepEqual(result.diagnostics[0].location, origin(2));
});

test('an explicit generated-ID alias is reserved before display-only inference', () => {
  const input = document(compile('create "Gate" as _participant_1\n17 -> _participant_1: Assign'));
  assert.deepEqual(input.participants.map(row => row.id), ['_participant_2', '_participant_1']);
  assert.equal(input.events[0].lifecycle, 'create');
});

test('an untyped create diagnoses an unsupported bracketed header at its opener', () => {
  const result = compile('create Gate [\nDisplay\n]\nDesk -> Gate: Assign');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'This sequence declaration does not accept a bracketed header block.');
  assert.deepEqual(result.diagnostics[0].location, origin(1, 13));
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the aliases, order and linked creations in the example`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.participants.map(row => [row.id, row.label]),
      [['Loader', undefined], ['Card', 'Warehouse card'], ['_participant_1', '17']]);
    assert.deepEqual(model.events.filter(event => event.lifecycle).map(event => event.to), ['Card', '_participant_1']);
    assert.deepEqual(model.participants[2].link, { href: 'guide' });
  });
}
