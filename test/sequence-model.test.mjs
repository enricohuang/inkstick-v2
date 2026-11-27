import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/sequence.json', import.meta.url), 'utf8'));

test('Sequence JSON preserves event order and independent send and receive identities', () => {
  const result = parseModel({ ...input, participants: [...input.participants].reverse() });
  assert.equal(result.numbering, false);
  assert.deepEqual(result.participants.map(({ id }) => id), ['Library', 'Reader']);
  assert.deepEqual(result.events.map(({ from, to, kind }) => [from, to, kind]), [
    ['Reader', 'Library', 'sync'], ['Library', 'Reader', 'reply'],
  ]);
});

test('the Sequence builder produces the exact canonical JSON model', () => {
  const built = diagram('sequence').participant('Reader').participant('Library')
    .message('Reader', 'Library', 'lookup')
    .message('Library', 'Reader', 'found', { kind: 'reply' });
  assert.deepEqual(built.build(), parseModel(input));
  assert.deepEqual(JSON.parse(JSON.stringify(built)), parseModel(input));
});

test('Sequence validation reports missing or duplicate participant IDs', () => {
  const result = validateModel({ ...input, participants: [input.participants[0], input.participants[0]], events: [input.events[0]] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics, [
    { severity: 'error', code: 'duplicate-id', path: 'participants.1.id', message: 'Duplicate participant "Reader".' },
    { severity: 'error', code: 'unknown-participant', path: 'events.0.to', message: 'Unknown participant "Library".' },
  ]);
});
