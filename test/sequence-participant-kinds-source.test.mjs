import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const file = 'kinds.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const authored = await readFile(new URL('../examples/sequence-participant-kinds-source.ink', import.meta.url), 'utf8');
const kinds = ['boundary', 'control', 'entity', 'database', 'collections', 'queue'];
const roster = ['Desk', 'Review', 'Receipt', 'Store', 'Cards', 'Dispatch'];

function read(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const kind of kinds) {
  test(`a compact ${kind} keyword creates the corresponding canonical participant`, () => {
    const result = compile(`${kind.toUpperCase()} Desk\nDesk -> Review: Check`);
    const doc = read(result);
    assert.deepEqual(doc.participants, [{ id: 'Desk', kind }, { id: 'Review', kind: 'participant' }]);
    assert.deepEqual([doc.events[0].from, doc.events[0].to], ['Desk', 'Review']);
    assert.deepEqual(result.sourceMap['participants.0'], origin(1));
  });
}

test('a quoted display name retains its implicit ID across occurrences', () => {
  const result = compile('database "庫存 records"\nDesk -> "庫存 records": Lookup');
  const document = read(result);
  assert.deepEqual(document.participants[0], { id: '_participant_1', kind: 'database', label: '庫存 records' });
  assert.equal(document.events[0].to, '_participant_1');
});

test('a reverse alias with a quoted collection name keeps the alias and semantic arrow ends', () => {
  const result = compile('collections Cards as "Reviewed stock cards"\nDesk <- Cards: Checked');
  const document = read(result);
  assert.deepEqual(document.participants[0], { id: 'Cards', kind: 'collections', label: 'Reviewed stock cards' });
  assert.deepEqual([document.events[0].from, document.events[0].to], ['Cards', 'Desk']);
});

test('a queue declaration can own a spot, caption, signed order and link', () => {
  const source = 'queue "Outbound requests" as Dispatch <<(Q,#D8C9ED) release>> order -2 [[https://example.org/dispatch]]';
  const result = compile(source);
  assert.deepEqual(read(result).participants[0], {
    id: 'Dispatch', kind: 'queue', label: 'Outbound requests', order: -2,
    spot: { label: 'Q', color: '#D8C9ED' }, stereotypes: ['release'],
    link: { href: 'https://example.org/dispatch' },
  });
  assert.deepEqual(result.sourceMap['participants.0.spot'], origin(1, source.indexOf('<<') + 1));
  assert.deepEqual(result.sourceMap['participants.0.order'], origin(1, source.indexOf('order') + 1));
  assert.deepEqual(result.sourceMap['participants.0.link'], origin(1, source.indexOf('[[') + 1));
});

test('a changed kind preserves the first shape when a later declaration moves it', () => {
  const source = 'boundary Desk\nqueue Dispatch\n  control Desk';
  const result = compile(source);
  const document = read(result);
  assert.deepEqual(document.participants.map(item => [item.id, item.kind]), [['Dispatch', 'queue'], ['Desk', 'boundary']]);
  assert.equal(result.diagnostics[0].code, 'sequence-redeclaration-ignored');
  assert.equal(result.diagnostics[0].message, 'The first declaration of Desk retains its kind.');
  assert.deepEqual(result.diagnostics[0].location, origin(3, 3));
  assert.deepEqual(result.sourceMap['participants.1'], origin(1));
});

test('a repeated equal kind keeps the existing origin without warning', () => {
  const result = compile('control Desk\nentity Ticket\ncontrol Desk');
  assert.deepEqual(read(result).participants.map(item => item.id), ['Ticket', 'Desk']);
  assert.deepEqual(result.sourceMap['participants.1'], origin(1));
  assert.deepEqual(result.diagnostics, []);
});

test('an explicit caption equal to the implied name leaves no change to report', () => {
  const result = compile('queue Desk\nqueue "Desk" as Desk');
  assert.equal(read(result).participants[0].label, undefined);
  assert.deepEqual(result.diagnostics, []);
});

test('an inferred participant retains its first shape when a kind is added later', () => {
  const result = compile('Desk -> Review: Check\ndatabase Desk');
  const { participants } = read(result);
  assert.equal(participants.find(item => item.id === 'Desk').kind, 'participant');
  assert.equal(result.diagnostics[0].message, 'The first declaration of Desk retains its kind.');
});

test('a malformed unterminated quoted name reports its physical opening quote', () => {
  const source = '  entity "Unclosed';
  const result = compile(source);
  assert.equal(result.ok, false);
  const error = result.diagnostics[0];
  assert.equal(error.message, 'Unclosed quoted name.');
  assert.deepEqual(error.location, origin(1, source.indexOf('"') + 1));
  assert.deepEqual(error.expected, ['"']);
});

test('a role without a name produces the participant name diagnostic', () => {
  const result = compile('database');
  assert.equal(result.ok, false);
  const error = result.diagnostics[0];
  assert.equal(error.code, 'text-syntax');
  assert.deepEqual(error.location, origin(1, 9));
  assert.deepEqual(error.expected, ['participant ID', 'quoted name']);
});

test('all compact kinds lower through the same roster and typed message binding', () => {
  const result = compile(authored);
  const document = read(result);
  assert.deepEqual(document.participants.map(item => [item.id, item.kind]), roster.map((id, index) => [id, kinds[index]]));
  assert.deepEqual(document.events[0], {
    type: 'message', kind: 'sync', from: 'Desk', to: 'Review', label: 'Verify inventory',
  });
  assert.deepEqual(document.participants.at(-1).spot, { label: 'Q', color: '#D8C9ED' });
});

for (const renderer of rendererNames) {
  test(`${renderer} paints all compact roles on the selected page and preserves their types`, async () => {
    const result = await render(authored, { renderer, metadata: true });
    const { svg } = renderPageFromResult(result, 2);
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const groups = Array.from(document.getElementsByTagName('g'));
    for (const attribute of ['data-participant', 'data-footbox']) {
      assert.deepEqual(groups.filter(item => item.hasAttribute(attribute)).map(item => item.getAttribute(attribute)), roster);
    }
    assert.ok(svg.replace(/<metadata[^>]*>[\s\S]*?<\/metadata>/g, '').includes('Release request accepted'));
    assert.deepEqual(extractDiagramMetadata(result.svg).model.participants.map(participant => participant.kind), kinds);
  });
}
