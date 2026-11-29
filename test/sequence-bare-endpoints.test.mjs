import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'dispatch.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-bare-endpoints.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [left, right] of [
  ['17', '19'], ['倉庫', 'Café'], ['svc@zone', 'area.field'], ['.box', '@owner'],
]) {
  test(`bare endpoints ${left} and ${right} infer Lifelines and literal captions`, () => {
    const result = compile(`${left} -> ${right}: Confirm`);
    const input = document(result);
    assert.deepEqual(input.participants.map(({ id, kind, label }) => [id, kind, label]), [
      ['_participant_1', 'participant', left], ['_participant_2', 'participant', right],
    ]);
    assert.deepEqual(input.events[0], {
      type: 'message', from: '_participant_1', to: '_participant_2', kind: 'sync', label: 'Confirm',
    });
    assert.deepEqual(result.sourceMap['events.0.from'], origin(1));
    assert.deepEqual(result.sourceMap['events.0.to'], origin(1, left.length + 5));
    assert.deepEqual(result.sourceMap['participants.1.label'], origin(1, left.length + 5));
  });
}

test('adjacent asynchronous arrows keep both dashes', () => {
  const input = document(compile('倉庫-->>area.field: Dispatch'));
  assert.deepEqual(input.events[0], {
    type: 'message', from: '_participant_1', to: '_participant_2', kind: 'async',
    label: 'Dispatch', notation: { line: 'dashed' },
  });
});

test('a reverse arrow swaps the semantic endpoints and keeps roster order', () => {
  const result = compile('  port.1<<--17: Dispatch');
  const input = document(result);
  assert.deepEqual(input.participants.map(item => item.label), ['port.1', '17']);
  assert.deepEqual(input.events[0], {
    type: 'message', from: '_participant_2', to: '_participant_1', kind: 'async',
    label: 'Dispatch', notation: { line: 'dashed' },
  });
  assert.deepEqual(result.sourceMap['events.0.from'], origin(1, 13));
  assert.deepEqual(result.sourceMap['events.0.to'], origin(1, 3));
});

test('an adjacent arrow leaves a supported hyphenated identifier intact', () => {
  const input = document(compile('participant intake-desk\nintake-desk-->17: Dispatch'));
  assert.equal(input.events[0].kind, 'reply');
  assert.equal(input.events[0].from, 'intake-desk');
  assert.equal(input.events[0].to, '_participant_1');
});

test('a bare and a quoted spelling of one display name share a Lifeline', () => {
  const input = document(compile('17 -> "17": Transfer within tray'));
  assert.equal(input.participants.length, 1);
  assert.equal(input.events[0].from, input.events[0].to);
});

test('explicit aliases keep their own captions and kinds', () => {
  const input = document(compile('queue "Gate" as 17\ndatabase 倉庫 as "Stock"\n倉庫 <-- 17: Read'));
  assert.deepEqual(input.participants, [
    { id: '_participant_1', kind: 'queue', label: 'Gate' },
    { id: '_participant_2', kind: 'database', label: 'Stock' },
  ]);
  assert.deepEqual([input.events[0].from, input.events[0].to], ['_participant_1', '_participant_2']);
});

test('inferred displays reserve canonical IDs used on later rows', () => {
  const input = document(compile('17 -> _participant_1: Transfer\nqueue _participant_2\n17 <- 倉庫: Receive'));
  assert.deepEqual(input.participants.map(item => item.id), [
    '_participant_3', '_participant_1', '_participant_2', '_participant_4',
  ]);
  assert.deepEqual(input.events.map(({ from, to }) => [from, to]), [
    ['_participant_3', '_participant_1'], ['_participant_4', '_participant_3'],
  ]);
});

test('bare display names connect to explicit and implicit boundaries', () => {
  const input = document(compile('[->倉庫: Request\n倉庫->: Confirm'));
  assert.equal(input.participants.length, 1);
  assert.deepEqual(input.events[0].from, { kind: 'boundary', side: 'left' });
  assert.deepEqual(input.events[1].to, { kind: 'boundary', side: 'right' });
});

test('a short boundary keeps its side on a reverse reply', () => {
  const input = document(compile('?<--19: Acknowledge'));
  assert.equal(input.events[0].from, '_participant_1');
  assert.deepEqual(input.events[0].to, { kind: 'boundary', side: 'left', short: true });
});

test('a whole-message URL retains its position beside a bare endpoint', () => {
  const source = 'svc@zone -> area.field [[guide]]: Dispatch';
  const result = compile(source);
  assert.deepEqual(document(result).events[0].link, { href: 'guide' });
  assert.deepEqual(result.sourceMap['events.0.link'], origin(1, source.indexOf('[[') + 1));
});

test('a whole-message URL can follow an omitted boundary endpoint', () => {
  const input = document(compile('受付 -> [[guide]]: Dispatch'));
  assert.deepEqual(input.events[0].link, { href: 'guide' });
  assert.deepEqual(input.events[0].to, { kind: 'boundary', side: 'right' });
});

test('a named source envelope preserves the authored endpoint rows', () => {
  const result = compile('@startuml Store\n  粗報<--1: Dispatch\n@enduml');
  document(result);
  assert.deepEqual(result.sourceMap['events.0.from'], origin(2, 8));
  assert.deepEqual(result.sourceMap['events.0.to'], origin(2, 3));
});

test('a preprocessed display retains the physical variable position', () => {
  const result = compile('@startuml\n!$owner="倉庫"\n$owner -> 17: Stock\n@enduml');
  assert.deepEqual(document(result).participants.map(item => item.label), ['倉庫', '17']);
  assert.deepEqual(result.sourceMap['events.0.from'], origin(3));
  assert.deepEqual(result.sourceMap['events.0.to'], origin(3, 11));
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the compact example with the three authored captions and four messages`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.participants.map(item => item.label), ['Receiving desk', '倉庫', 'Release tray']);
    assert.equal(model.events.length, 4);
    assert.deepEqual(model.events[3].to, { kind: 'boundary', side: 'right' });
    for (const caption of ['Receiving desk', '倉庫', 'Release tray']) assert.ok(result.svg.includes(caption));
  });
}
