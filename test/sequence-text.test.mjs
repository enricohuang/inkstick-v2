import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseModel, parseText, renderSvg } from '@inkstick/core';

const directory = new URL('../examples/', import.meta.url);
const text = await readFile(new URL('sequence.ink', directory), 'utf8');
const input = JSON.parse(await readFile(new URL('sequence.json', directory), 'utf8'));

test('Sequence text, JSON and the documented example render the same canonical conversation', async () => {
  assert.deepEqual(parseText(text), parseModel(input));
  assert.equal(await renderSvg(text), await renderSvg(input));
});

test('omitted declarations use encounter order and reverse arrows retain physical endpoints', () => {
  const r = compileText('\uFEFF@startuml\r\n  Library<-Reader: lookup: ISBN\r\n@enduml');
  assert.equal(r.ok, true);
  assert.deepEqual(r.input.participants.map(({ id }) => id), ['Library', 'Reader']);
  assert.deepEqual(r.input.events, [{ type: 'message', from: 'Reader', to: 'Library', kind: 'sync', label: 'lookup: ISBN' }]);
  assert.deepEqual(r.sourceMap['events.0.from'], { line: 2, column: 12 });
  assert.deepEqual(r.sourceMap['events.0.to'], { line: 2, column: 3 });
});

test('a dashed doubled arrow preserves async semantics and dashed paint', async () => {
  const source = 'Reader -->> Library: queue';
  assert.deepEqual(parseText(source).events[0], {
    type: 'message', from: 'Reader', to: 'Library', label: 'queue',
    kind: 'async', notation: { line: 'dashed' },
  });
  assert.match(await renderSvg(source), /data-kind="async" data-target-marker="open"[^]*?stroke-dasharray="6 5"/);
});

test('compact dashed arrows keep both arrow dashes and authored hyphens in participant IDs', () => {
  const input = ['Desk-west-->Hub: ready', 'Hub<--Desk-west: return', 'Desk-west-->>Hub: queue',
    'Hub<<--Desk-west: async return', 'Trailing- --> Hub: explicit name'].join('\n');
  const model = parseText(input);
  assert.deepEqual(model.participants.map(participant => participant.id), ['Desk-west', 'Hub', 'Trailing-']);
  assert.deepEqual(model.events.map(({ from, to, kind }) => [from, to, kind]), [
    ['Desk-west', 'Hub', 'reply'], ['Desk-west', 'Hub', 'reply'],
    ['Desk-west', 'Hub', 'async'], ['Desk-west', 'Hub', 'async'],
    ['Trailing-', 'Hub', 'reply'],
  ]);
  assert.equal(model.events[2].notation.line, 'dashed');
  assert.equal(model.events[3].notation.line, 'dashed');
});

test('explicit redeclaration reorders lifelines and keeps their first captions and origins', () => {
  const result = compileText('actor "First name" as A\nparticipant B\nparticipant "Later name" as A\nA -> B: Work');
  assert.deepEqual(result.input.participants, [
    { id: 'B', kind: 'participant' }, { id: 'A', label: 'First name', kind: 'actor' },
  ]);
  assert.deepEqual(result.sourceMap['participants.1'], { line: 1, column: 1 });
  assert.deepEqual(result.sourceMap['participants.1.label'], { line: 1, column: 8 });
  assert.deepEqual([result.input.events[0].from, result.input.events[0].to], ['A', 'B']);
});

test('ordinary repeated message references keep order when a later declaration moves an inferred lifeline', () => {
  const result = compileText('A -> B: Start\nC -> A: Continue\nactor "Late name" as A\nC -> B: Finish');
  assert.deepEqual(result.input.participants.map(participant => [participant.id, participant.kind, participant.label]),
    [['B', 'participant', undefined], ['C', 'participant', undefined], ['A', 'participant', undefined]]);
  assert.deepEqual(result.sourceMap['participants.2'], { line: 1, column: 1 });
});

test('a failed participant declaration reports the expected name location', () => {
  const r = compileText('  participant ');
  assert.equal(r.ok, false);
  assert.deepEqual(r.diagnostics[0].location, { line: 1, column: 14 });
  assert.deepEqual(r.diagnostics[0].expected, ['participant ID', 'quoted name']);
  assert.ok(r.diagnostics[0].hint);
});
