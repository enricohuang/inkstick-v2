import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const file = 'execution-shortcuts.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-execution-shortcuts.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

const eventKinds = input => input.events.map(event => [event.type, event.participant]);

for (const source of ['Desk -> Tray ++: Allocate', 'Desk -> Tray++: Allocate']) {
  test(`activation follows its message for ${source}`, () => {
    const result = compile(source);
    const input = document(result);
    assert.deepEqual(input.events, [
      { type: 'message', kind: 'sync', from: 'Desk', to: 'Tray', label: 'Allocate' },
      { type: 'activate', participant: 'Tray' },
    ]);
    assert.deepEqual(result.sourceMap['events.1.shortcuts'], origin(1, source.indexOf('++') + 1));
    assert.deepEqual(result.sourceMap['events.1.to'], result.sourceMap['events.0.to']);
  });
}

test('a reverse execution shortcut activates the semantic receiver', () => {
  const input = document(compile('Desk <-- Tray ++: Allocate'));
  assert.deepEqual([input.events[0].from, input.events[0].to, input.events[0].kind], ['Tray', 'Desk', 'reply']);
  assert.deepEqual(input.events[1], { type: 'activate', participant: 'Desk' });
});

for (const [suffix, actions] of [
  ['--++', [['deactivate','Tray'], ['activate','Slot']]],
  ['++--', [['activate','Slot'], ['deactivate','Tray']]],
]) {
  test(`compound execution shortcut ${suffix} preserves its written action order`, () => {
    const result = compile(`Desk -> Tray ++: First\nTray -> Slot ${suffix}: Next\nSlot --> Desk --: Done`);
    assert.deepEqual(eventKinds(document(result)), [
      ['message',undefined], ['activate','Tray'], ['message',undefined],
      ...actions, ['message',undefined], ['deactivate','Slot'],
    ]);
    assert.deepEqual(result.sourceMap['events.3.shortcuts'], origin(2, 14));
    assert.deepEqual(result.sourceMap['events.4.shortcuts'], origin(2, 14));
  });
}

for (const source of ['Desk -> Tray --: End', 'Desk -> Tray--: End']) {
  test(`a deactivation with no execution keeps the message for ${source}`, () => {
    const result = compile(source);
    assert.deepEqual(eventKinds(document(result)), [['message',undefined]]);
    assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]),
      [['sequence-execution-noop', origin(1, source.indexOf('--') + 1)]]);
  });
}

test('a hyphenated alias keeps its internal dash when a shortcut follows it', () => {
  const result = compile('participant intake-desk\nDesk -> intake-desk ++: Allocate\nintake-desk --> Desk --: Return');
  assert.deepEqual(eventKinds(document(result)), [
    ['message',undefined], ['activate','intake-desk'], ['message',undefined], ['deactivate','intake-desk'],
  ]);
});

test('successive deactivations close nested executions one level at a time', () => {
  const result = compile('Desk -> Tray ++\nDesk -> Tray ++\nTray --> Desk --\nTray --> Desk --');
  assert.deepEqual(eventKinds(document(result)).filter(event => event[0] !== 'message'), [
    ['activate','Tray'], ['activate','Tray'], ['deactivate','Tray'], ['deactivate','Tray'],
  ]);
  assert.deepEqual(result.diagnostics, []);
});

test('standalone and message execution commands share their activation depth', () => {
  const result = compile('Desk -> 倉庫 ++\nactivate 倉庫\n倉庫 --> Desk --\ndeactivate 倉庫');
  const input = document(result);
  assert.equal(input.participants[1].label, '倉庫');
  assert.deepEqual(eventKinds(input).filter(event => event[0] !== 'message'), [
    ['activate','_participant_1'], ['activate','_participant_1'],
    ['deactivate','_participant_1'], ['deactivate','_participant_1'],
  ]);
});

for (const source of ['[-> Tray ++: Begin', 'Tray ->] ++: Begin', 'Tray <- ++: Begin', 'Tray ->? ++: Begin']) {
  test(`a boundary activation uses the sole known participant for ${source}`, () => {
    const input = document(compile(source));
    assert.deepEqual(input.participants.map(row => row.id), ['Tray']);
    assert.deepEqual(input.events[1], { type: 'activate', participant: 'Tray' });
  });
}

test('outgoing boundary deactivation closes the known sender', () => {
  const input = document(compile('activate Tray\nTray ->] --: Finish'));
  assert.deepEqual(input.events[2], { type: 'deactivate', participant: 'Tray' });
});

test('incoming boundary deactivation closes the known receiver', () => {
  const input = document(compile('activate Tray\n[-> Tray --: Finish'));
  assert.deepEqual(input.events[2], { type: 'deactivate', participant: 'Tray' });
});

test('a whole-message URL follows the execution shortcut and retains its origin', () => {
  const source = 'Desk -> Tray ++ [[guide]]: Allocate';
  const result = compile(source);
  assert.deepEqual(document(result).events[0].link, { href: 'guide' });
  assert.deepEqual(result.sourceMap['events.0.link'], origin(1, source.indexOf('[[') + 1));
  assert.deepEqual(result.sourceMap['events.1.link'], result.sourceMap['events.0.link']);
});

test('a pending creation can receive a message and start an execution on that row', () => {
  const result = compile('create Tray\nDesk -> Tray ++: Open');
  const input = document(result);
  assert.equal(input.events[0].lifecycle, 'create');
  assert.deepEqual(input.events[1], { type: 'activate', participant: 'Tray' });
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1));
  assert.deepEqual(result.sourceMap['events.1.shortcuts'], origin(2, 14));
});

test('a prefixed lifecycle message reports an execution shortcut conflict', () => {
  const source = 'create Desk -> Tray ++: Allocate';
  const result = compile(source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'A legacy lifecycle message prefix cannot combine with shortcuts.');
  assert.deepEqual(result.diagnostics[0].location, origin(1, source.indexOf('++') + 1));
});

for (const suffix of ['++**','++--++']) {
  test(`execution shortcut compound ${suffix} reports its conflict at the suffix`, () => {
    const source = `Desk -> Tray ${suffix}: Allocate`;
    const result = compile('participant Tray\n' + source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'Conflicting or duplicated message shortcuts.');
    assert.deepEqual(result.diagnostics[0].location, origin(2, source.indexOf(suffix) + 1));
  });
}

test('an unbalanced operand selects the shared displayed execution order', () => {
  const source = 'alt open\nDesk -> Tray ++\nTray --> Desk --\nelse closed\nDesk -> Tray ++\nend';
  const result = compile(source);
  const input = document(result);
  assert.equal(input.executionOrder, 'display');
  assert.deepEqual(input.events[0].operands.map(operand => operand.events.map(event => event.type)),
    [['message','activate','message','deactivate'], ['message','activate']]);
  assert.deepEqual(result.diagnostics.map(row => row.code), ['sequence-display-executions']);
  assert.deepEqual(validate(source, { sourceName: file }).diagnostics.find(row => row.code === 'open-activation')?.location,
    origin(6));
});

for (const renderer of rendererNames) {
  test(`${renderer} draws both execution spans from the shortcut example`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(eventKinds(model), [
      ['message',undefined], ['activate','Register'], ['message',undefined], ['deactivate','Register'],
      ['activate','Review'], ['message',undefined], ['deactivate','Review'],
    ]);
    assert.deepEqual(result.layout.executions.map(span => span.participant), ['Register','Review']);
    assert.ok(result.layout.executions.every(span => span.end > span.start));
  });
}
