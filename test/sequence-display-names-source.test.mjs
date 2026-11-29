import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'identities.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-display-names-source.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [kind, name] of [
  ['queue', '17'], ['control', '1.2'], ['boundary', '庫存'], ['actor', 'Cité'],
  ['database', 'svc@zone'], ['entity', 'area.field'],
]) {
  test(`bare ${kind} display name ${name} gets a stable generated ID`, () => {
    const result = compile(`${kind} ${name}`);
    assert.deepEqual(document(result).participants, [{ id: '_participant_1', kind, label: name }]);
    assert.deepEqual(result.sourceMap['participants.0'], origin(1));
  });
}

test('a quoted caption can use a numeric alias and a quoted endpoint binds it', () => {
  const result = compile('queue "Reviewed shelf" as 17\nA -> "17": Deliver');
  const input = document(result);
  assert.deepEqual(input.participants[0], { id: '_participant_1', kind: 'queue', label: 'Reviewed shelf' });
  assert.equal(input.events[0].to, '_participant_1');
});

test('a numeric alias can precede its explicit quoted caption', () => {
  const result = compile('queue 17 as "Seventeen"\n"17" -> A: Deliver');
  const input = document(result);
  assert.deepEqual(input.participants[0], { id: '_participant_1', kind: 'queue', label: 'Seventeen' });
  assert.equal(input.events[0].from, '_participant_1');
});

test('two bare tokens use the first as caption and the second as identity', () => {
  const result = compile('control 17 as 19\n"19" -> Desk: Review');
  const input = document(result);
  assert.deepEqual(input.participants[0], { id: '_participant_1', kind: 'control', label: '17' });
  assert.equal(input.events[0].from, '_participant_1');
});

test('a later canonical ID is reserved before generating a display-only ID', () => {
  const result = compile('queue 17\nqueue _participant_1\n"17" -> _participant_1: Deliver');
  const input = document(result);
  assert.deepEqual(input.participants.map(item => item.id), ['_participant_2', '_participant_1']);
  assert.deepEqual([input.events[0].from, input.events[0].to], ['_participant_2', '_participant_1']);
});

test('a quoted repeat uses the original bare identity and location', () => {
  const result = compile('queue 17\nqueue "17"');
  assert.deepEqual(document(result).participants, [{ id: '_participant_1', kind: 'queue', label: '17' }]);
  assert.deepEqual(result.sourceMap['participants.0'], origin(1));
  assert.deepEqual(result.diagnostics, []);
});

test('redeclaration warnings use the authored display identity', () => {
  const result = compile('control 17\ncontrol "Retitled" as 17');
  assert.equal(document(result).participants[0].label, '17');
  assert.equal(result.diagnostics[0].message, 'The first declaration of 17 retains its label.');
  assert.deepEqual(result.diagnostics[0].location, origin(2));
});

test('bare display names preserve other participant modifiers and their positions', () => {
  const source = 'queue 17 <<readiness>> order 2 [[guide]]';
  const result = compile(source);
  assert.deepEqual(document(result).participants[0], {
    id: '_participant_1', kind: 'queue', label: '17', stereotypes: ['readiness'], order: 2, link: { href: 'guide' },
  });
  assert.deepEqual(result.sourceMap['participants.0.order'], origin(1, source.indexOf('order') + 1));
  assert.deepEqual(result.sourceMap['participants.0.link'], origin(1, source.indexOf('[[') + 1));
});

test('a token outside the bare name grammar is located after the role word', () => {
  const source = '  participant 😄';
  const result = compile(source);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, origin(1, source.indexOf('😄') + 1));
  assert.deepEqual(result.diagnostics[0].expected, ['participant ID', 'quoted name']);
});

test('the canonical caption maps back to the first character of a bare numeric name', () => {
  const result = compile('  entity 123');
  assert.equal(document(result).participants[0].label, '123');
  assert.deepEqual(result.sourceMap['participants.0.label'], origin(1, 10));
});

test('separate bare Unicode displays bind the same quoted identities on each end', () => {
  const result = compile('database 庫存\nqueue 文書\n"庫存" -> "文書": Review');
  const input = document(result);
  assert.deepEqual(input.participants.map(item => item.label), ['庫存', '文書']);
  assert.deepEqual([input.events[0].from, input.events[0].to], ['_participant_1', '_participant_2']);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders and recovers bare display names and one identity per participant`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.participants.map(item => [item.id, item.label]), [
      ['Desk', 'Dispatch counter'], ['_participant_1', '倉庫'], ['_participant_2', '17'], ['_participant_3', 'Review'],
    ]);
    assert.deepEqual(model.events.map(item => [item.from, item.to]), [
      ['Desk', '_participant_1'], ['_participant_1', '_participant_3'], ['_participant_3', '_participant_2'],
    ]);
    assert.ok(result.svg.includes('Queue the verified release'));
  });
}
