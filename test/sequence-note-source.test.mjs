import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  compileText, extractDiagramMetadata, render, renderImageMap, rendererNames, validate,
} from '@inkstick/core';

const file = 'notes.ink';
const compile = source => compileText(source, { sourceName: file });
const model = result => { assert.ok(result.ok, JSON.stringify(result.diagnostics)); return result.input; };
const example = await readFile(new URL('../examples/sequence-note-source.ink', import.meta.url), 'utf8');
const base = 'https://example.org/dispatch/';

test('lowers an inline note over participants and preserves colons in its caption', () => {
  const result = compile('note over Desk, Courier : Inspect: receipt');
  const input = model(result);
  assert.equal(input.type, 'sequence');
  assert.deepEqual(input.participants.map(participant => participant.id), ['Desk', 'Courier']);
  assert.deepEqual(input.events, [{ type: 'note', over: ['Desk', 'Courier'], label: 'Inspect: receipt' }]);
  assert.deepEqual(result.sourceMap['events.0.over.1'], { file, line: 1, column: 17 });
  const escaped = 'note over Desk: Review\\nFile';
  const next = compile(escaped);
  assert.equal(model(next).events[0].label, 'Review\nFile');
  assert.equal(next.sourceMap['events.0.label.$display.1'].displayColumns[0], escaped.indexOf('File') + 1);
});

test('uses the final displayed participant identities for an across note', () => {
  const input = model(compile('note across : Review\nparticipant Desk\nparticipant Queue\nparticipant Desk'));
  assert.deepEqual(input.participants.map(participant => participant.id), ['Queue', 'Desk']);
  assert.deepEqual(input.events[0], { type: 'note', position: 'across', over: ['Queue', 'Desk'], label: 'Review' });
});

test('quoted note participants reserve aliases defined later in the source', () => {
  const source = 'note over "Shipping desk" : Review\nparticipant _participant_1';
  const result = compile(source);
  assert.deepEqual(model(result).events[0].over, ['_participant_2']);
  assert.equal(result.input.participants[0].label, 'Shipping desk');
  assert.deepEqual(result.sourceMap['events.0.over.0'], { file, line: 1, column: 11 });
});

test('shaped note blocks accept a matching closing keyword or end note', () => {
  const input = model(compile('rnote over Desk\nRecord the pickup\nend rnote\nhnote over Desk\nSign here\nend note'));
  assert.deepEqual(input.events.map(({ shape, label }) => [shape, label]), [
    ['rectangle', 'Record the pickup'], ['hexagon', 'Sign here'],
  ]);
});

test('aligns a slash-prefixed note with the adjacent authored note', async () => {
  const source = 'note over Desk : Review\n /note over Courier : File';
  const input = model(compile(source));
  assert.equal(input.events[1].aligned, true);
  assert.deepEqual((await render(source)).layout.rows.map(row => row.y), [150, 150]);
});

test('retains the source location when an aligned note lacks an adjacent predecessor', () => {
  const result = validate('  / note over Desk : Review');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'sequence-note-alignment');
  assert.deepEqual(result.diagnostics[0].location, { line: 1, column: 3 });
});

test('multiline note bodies preserve blank, family, page and style rows literally', () => {
  const source = 'note over Desk\n\n  class Report\n  newpage draft\n  <style>\n\nend note\nparticipant Courier';
  const result = compile(source);
  const input = model(result);
  assert.equal(input.type, 'sequence');
  assert.deepEqual(input.events, [{ type: 'note', over: ['Desk'], label: '\nclass Report\nnewpage draft\n<style>\n' }]);
  assert.deepEqual(input.participants.map(participant => participant.id), ['Desk', 'Courier']);
  assert.deepEqual(result.sourceMap['events.0.label.$display.3'], { file, line: 5, column: 3 });
});

test('preserves an empty inline note caption and an empty note block', () => {
  const input = model(compile('note over Desk:\nnote over Desk\nend note'));
  assert.deepEqual(input.events.map(note => note.label), ['', '']);
});

test('retains a whole-note URL and a nested operand origin', () => {
  const source = 'opt Accepted\n  note over Desk[[guide{Record all parcels}]] : Review\nend';
  const result = compile(source);
  const [frame] = model(result).events;
  assert.deepEqual(frame.operands[0].events[0].link, { href: 'guide', tooltip: 'Record all parcels' });
  assert.deepEqual(result.sourceMap['events.0.operands.0.events.0.link'], { file, line: 2, column: 17 });
});

test('a note owner captures the active source URL prefix before a later node link', () => {
  const source = [
    'skinparam topurl before/', 'note over Desk [[guide]] : Review',
    'skinparam topurl after/', 'participant Courier [[records]]',
  ].join('\n');
  const result = compile(source);
  const input = model(result);
  assert.deepEqual(input.events[0].link, { href: 'guide', baseUrl: 'before/' });
  assert.deepEqual(input.participants[1].link, { href: 'records', baseUrl: 'before/' });
  assert.deepEqual(result.sourceMap['events.0.link.baseUrl'], { file, line: 1, column: 1 });
});

for (const [source, first, column, message, code] of [
  ['note over : Caption', 1, 11, 'Expected a participant ID or a double-quoted name.', 'text-syntax'],
  ['note over Desk\nCaption\nend hnote', 1, 1, 'Unclosed note; add end note.', 'text-syntax'],
  ['note over Desk [[[guide]]] : Caption', 1, 16, 'Too many opening hyperlink brackets.', 'text-syntax'],
  ['note over Desk [[guide] : Caption', 1, 16, 'Unclosed hyperlink.', 'text-syntax'],
  ['note over Desk [[data:text/plain,entry]] : Caption', 1, 16, 'This hyperlink target is not supported.', 'text-unsupported'],
  ['note over Desk [[first]] [[second]] : Caption', 1, 26, 'Unexpected text "[[second]] : Caption".', 'text-syntax'],
]) {
  test(`preserves compact note diagnostics for ${message}`, () => {
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: first, column });
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} renders canonical shapes, aligned captions and independent note source destinations`, async () => {
    const result = await renderImageMap(example, { renderer, metadata: true });
    const notes = result.layout.rows.filter(row => row.event.type === 'note');
    assert.equal(notes.length, 4);
    assert.equal(notes[1].y, notes[2].y);
    assert.equal(notes[3].event.shape, 'rectangle');
    assert.deepEqual(result.areas.map(area => area.href), [base + 'schedule', base + 'intake']);
    const input = extractDiagramMetadata(result.svg).model;
    assert.deepEqual(input.events[0].over, ['Desk', 'Register']);
    assert.equal(input.events[1].link.tooltip, 'Intake instructions');
  });
}
