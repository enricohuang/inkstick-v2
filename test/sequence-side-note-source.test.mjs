import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, renderPageFromResult, svgToImageMap } from '@inkstick/core';

const file = 'side-notes.ink';
const compile = source => compileText(source, { sourceName: file });
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}
const example = await readFile(new URL('../examples/sequence-side-note-source.ink', import.meta.url), 'utf8');

test('a side note adds the explicitly named participant and locates the target', () => {
  const result = compile('note left of Desk: Review');
  const input = model(result);
  assert.deepEqual(input.participants, [{ id: 'Desk', kind: 'participant' }]);
  assert.deepEqual(input.events, [{ type: 'note', position: 'left', over: ['Desk'], label: 'Review' }]);
  assert.deepEqual(result.sourceMap['events.0.over.0'], { file, line: 1, column: 14 });
});

test('a quoted side target creates a stable identity and readable display caption', () => {
  const result = compile('hnote right of "Parcel\\ndesk" [[guide]]: Review\nparticipant _participant_1');
  const input = model(result);
  assert.deepEqual(input.participants[0], { id: '_participant_2', kind: 'participant', label: 'Parcel\ndesk' });
  assert.deepEqual(input.events[0], {
    type: 'note', position: 'right', shape: 'hexagon', over: ['_participant_2'], label: 'Review', link: { href: 'guide' },
  });
  assert.deepEqual(result.sourceMap['events.0.over.0'], { file, line: 1, column: 16 });
});

test('a side target accepts a bare display name and the abbreviated explicit form', () => {
  const input = model(compile('note left Yard.门 : Review\nnote right of: Check'));
  assert.deepEqual(input.events.map(({ over }) => over), [['_participant_1'], ['of']]);
  assert.equal(input.participants[0].label, 'Yard.门');
});

test('an implicit side note uses semantic direction and has no explicit target origin', () => {
  const result = compile('Register <- Desk : Verify\nnote left: Review');
  const input = model(result);
  assert.deepEqual(input.participants.map(({ id }) => id), ['Register', 'Desk']);
  assert.deepEqual(input.events[1], { type: 'note', over: ['Desk', 'Register'], label: 'Review', position: 'left' });
  assert.equal(result.sourceMap['events.1.over.0'], undefined);
});

test('an implicit side note on a self-message covers the participant once', () => {
  const input = model(compile('Desk -> Desk : Verify\nnote left: Review'));
  assert.deepEqual(input.events[1].over, ['Desk']);
});

test('boundary messages supply only their actual participants to a side note', () => {
  const input = model(compile('[-> Desk : Found\nnote left: Review\nRegister ->] : Lost\nnote right: File'));
  assert.deepEqual(input.events[1].over, ['Desk']);
  assert.deepEqual(input.events[3].over, ['Register']);
});

test('an explicit side note and reference leave the preceding message available', () => {
  const input = model(compile('Desk -> Courier : Verify\nnote left of Pallet: Review\nref over Courier: Handoff\nnote right: File'));
  assert.deepEqual(input.events[1].over, ['Pallet']);
  assert.deepEqual(input.events[3].over, ['Desk', 'Courier']);
});

test('a page break keeps the preceding message available to a side note', () => {
  const input = model(compile('Desk -> Courier : Verify\nnewpage Filing\nnote left: Review'));
  assert.equal(input.events[1].type, 'page-break');
  assert.deepEqual(input.events[2].over, ['Desk', 'Courier']);
});

test('implicit notes follow authored message order across operand boundaries', () => {
  const input = model(compile('Desk -> Courier : Verify\nopt Accepted\nnote left: Review\nCourier -> Gate : Record\nend\nnote right: File'));
  assert.deepEqual(input.events[1].operands[0].events[0].over, ['Desk', 'Courier']);
  assert.deepEqual(input.events[2].over, ['Courier', 'Gate']);
});

test('a multiline side note shields its literal caption from family and page inference', () => {
  const result = compile('note left of Desk\n  class Label\n  newpage draft\n  Courier -> Gate : keep\nend note\nparticipant Register');
  const input = model(result);
  assert.equal(input.events.length, 1);
  assert.equal(input.events[0].label, 'class Label\nnewpage draft\nCourier -> Gate : keep');
  assert.deepEqual(input.participants.map(({ id }) => id), ['Desk', 'Register']);
  assert.deepEqual(result.sourceMap['events.0.label.$display.1'], { file, line: 3, column: 3 });
});

test('an implicit side block retains its header URL origin and matching close', () => {
  const result = compile('Desk -> Register : Verify\n  rnote right [[{Review notes}]]\n  Check the count\nend rnote');
  assert.deepEqual(model(result).events[1], {
    type: 'note', over: ['Desk', 'Register'], label: 'Check the count', position: 'right', shape: 'rectangle',
    link: { tooltip: 'Review notes' },
  });
  assert.deepEqual(result.sourceMap['events.1.link'], { file, line: 2, column: 15 });
});

for (const [statement, column, message] of [
  ['note right : Record', 1, 'A note on a message needs a preceding message.'],
  ['note right\n  Record', 1, 'Unclosed note; add end note.'],
  ['note left of Desk, Register : Record', 18, 'Unexpected text ", Register : Record".'],
  ['note right of "" : Record', 15, 'Participant names cannot be empty.'],
  ['note right of "Unfinished : Record', 15, 'Unclosed quoted name.'],
]) {
  test(`reports a physical side-note error for ${message}`, () => {
    const result = compile(`participant Register\n${statement}`);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 2, column });
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} renders side-note placements and independent URLs on both logical pages`, async () => {
    const image = await render(example, { renderer });
    const first = renderPageFromResult(image, 1);
    assert.deepEqual(svgToImageMap(first.svg).areas.map(area => area.href), ['https://example.org/dispatch/intake']);
    const notes = first.layout.rows.filter(row => row.event.type === 'note');
    assert.deepEqual(notes.map(row => [row.event.position, row.event.over]), [
      ['right', ['Desk', 'Register']], ['left', ['Desk']],
    ]);
    assert.equal(notes[0].y, notes[1].y);
    assert.equal(notes[1].event.shape, 'hexagon');
    const second = renderPageFromResult(image, 2);
    assert.deepEqual(new Set(svgToImageMap(second.svg).areas.map(area => area.href)), new Set(['https://example.org/dispatch/schedule']));
    assert.deepEqual(second.layout.rows.find(row => row.event.type === 'note').event.over, ['Desk', 'Register']);
  });
}
