import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'lifecycle-shortcuts.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-lifetime-shortcuts.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [arrow, kind] of [['->', 'sync'], ['-->', 'reply'], ['->>', 'async'], ['-->>', 'async']]) {
  test(`a creation shortcut preserves ${arrow} as a ${kind} arrow`, () => {
    const source = `Desk ${arrow} Tray **: Allocate`;
    const result = compile(source);
    assert.deepEqual(document(result).events[0], {
      type: 'message', kind, from: 'Desk', to: 'Tray', label: 'Allocate', lifecycle: 'create',
      ...(arrow === '-->>' && { notation: { line: 'dashed' } }),
    });
    assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1, source.indexOf('**') + 1));
  });
}

for (const [source, from, to] of [
  ['Desk -> Tray !!: End', 'Desk', 'Tray'], ['Tray <- Desk !!: End', 'Desk', 'Tray'],
]) {
  test(`destruction follows the semantic arrowhead in ${source}`, () => {
    const result = compile(source);
    assert.deepEqual(document(result).events[0], {
      type: 'message', kind: 'sync', from, to, label: 'End', lifecycle: 'destroy',
    });
    assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1, source.indexOf('!!') + 1));
  });
}

test('a left-facing creation keeps the first written participant visible first', () => {
  const input = document(compile('Tray <- Desk **: Allocate'));
  assert.deepEqual(input.participants.map(row => row.id), ['Tray', 'Desk']);
  assert.equal(input.events[0].from, 'Desk');
  assert.equal(input.events[0].to, 'Tray');
  assert.equal(input.events[0].lifecycle, 'create');
});

test('a lifecycle shortcut can follow an endpoint without whitespace', () => {
  const input = document(compile('Desk -> Tray**: Allocate\nDesk -> Tray!!: End'));
  assert.deepEqual(input.events.map(row => row.lifecycle), ['create', 'destroy']);
});

test('bare display endpoints keep the caption and semantic receiver when created', () => {
  const input = document(compile('受付 -> 倉庫 **: Allocate'));
  assert.deepEqual(input.participants.map(row => row.label), ['受付', '倉庫']);
  assert.equal(input.events[0].to, '_participant_2');
  assert.equal(input.events[0].lifecycle, 'create');
});

test('a quoted name keeps its full display caption with a lifecycle shortcut', () => {
  const input = document(compile('Desk -> "Follow-up slot" **: Allocate'));
  assert.equal(input.participants[1].label, 'Follow-up slot');
  assert.equal(input.events[0].lifecycle, 'create');
});

for (const source of ['[-> Tray **: Read', 'Tray -> **: Read', 'Tray <-] **: Read']) {
  test(`boundary creation keeps the message in ${source}`, () => {
    const result = compile(source);
    const input = document(result);
    assert.equal(input.events[0].lifecycle, undefined);
    assert.equal(input.participants.length, 1);
    assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]),
      [['sequence-boundary-create-noop', origin(1, source.indexOf('**') + 1)]]);
  });
}

for (const source of ['Tray ->] !!: End', 'Tray -> !!: End']) {
  test(`outgoing boundary destruction lowers after the message in ${source}`, () => {
    const result = compile(source);
    const input = document(result);
    assert.deepEqual(input.events, [
      { type: 'message', kind: 'sync', from: 'Tray', to: { kind: 'boundary', side: 'right' }, label: 'End' },
      { type: 'destroy', participant: 'Tray' },
    ]);
    assert.deepEqual(result.sourceMap['events.1.participant'], origin(1, source.indexOf('!!') + 1));
    assert.deepEqual(result.sourceMap['events.1.from'], result.sourceMap['events.0.from']);
    assert.deepEqual(result.sourceMap['events.1.to'], result.sourceMap['events.0.to']);
    assert.deepEqual(result.sourceMap['events.1.shortcuts'], result.sourceMap['events.0.shortcuts']);
  });
}

test('an incoming boundary destroy shortcut ends the receiving participant', () => {
  const input = document(compile('[-> Tray !!: End'));
  assert.deepEqual(input.events, [
    { type: 'message', kind: 'sync', from: { kind: 'boundary', side: 'left' }, to: 'Tray', label: 'End', lifecycle: 'destroy' },
  ]);
});

test('a whole-message URL can follow a lifecycle shortcut', () => {
  const source = 'Desk -> Tray ** [[guide]]: Allocate';
  const result = compile(source);
  assert.deepEqual(document(result).events[0].link, { href: 'guide' });
  assert.deepEqual(result.sourceMap['events.0.link'], origin(1, source.indexOf('[[') + 1));
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1, source.indexOf('**') + 1));
});

test('compact conflicting lifecycle shortcuts are diagnosed at the authored suffix', () => {
  const source = 'Desk -> Tray **!!: End';
  const result = compile('participant Tray\n' + source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Conflicting or duplicated message shortcuts.');
  assert.deepEqual(result.diagnostics[0].location, origin(2, source.indexOf('**') + 1));
});

test('a pending create rejects a second lifetime shortcut on its receiver', () => {
  const result = compile('create Tray\nDesk -> Tray **: Allocate');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'A message cannot combine a pending create directive with a lifetime shortcut.');
  assert.deepEqual(result.diagnostics[0].location, origin(2));
});

test('a legacy lifetime prefix rejects a second lifecycle shortcut at the suffix', () => {
  const source = 'create Desk -> Tray **: Allocate';
  const result = compile(source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'A legacy lifecycle message prefix cannot combine with shortcuts.');
  assert.deepEqual(result.diagnostics[0].location, origin(1, source.indexOf('**') + 1));
});

test('a boundary creation warning leaves an explicit pending creation available', () => {
  const result = compile('create Tray\n[-> Tray **: Allocate');
  assert.equal(document(result).events[0].lifecycle, 'create');
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1));
  assert.deepEqual(result.diagnostics.map(row => row.code), ['sequence-boundary-create-noop']);
});

test('a destruction shortcut closes the receiving execution', () => {
  const result = compile('Desk -> Tray: Start\nactivate Tray\nDesk -> Tray !!: End\ndeactivate Tray');
  assert.deepEqual(document(result).events.map(row => [row.type, row.lifecycle]),
    [['message', undefined], ['activate', undefined], ['message', 'destroy']]);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]), [['sequence-execution-noop', origin(4)]]);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the beginning and ending instances from the shortcuts`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.events.map(row => [row.from, row.to, row.kind, row.lifecycle]), [
      ['Dispatch', 'Tray', 'sync', 'create'], ['Tray', 'Dispatch', 'reply', undefined],
      ['Dispatch', 'Tray', 'sync', 'destroy'],
    ]);
    assert.ok(result.svg.includes('Close the receiving tray'));
  });
}
