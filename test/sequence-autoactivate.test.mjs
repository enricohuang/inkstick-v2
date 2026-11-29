import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'autoactivate.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-autoactivate.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

const events = input => input.events.map(event => [event.type, event.participant]);
const ordinary = 'Desk -> Tray: Call\nTray --> Desk: Reply';

for (const command of ['autoactivate on', 'AUTOACTIVATE ON']) {
  test(`${command} opens and closes one execution around a call`, () => {
    const result = compile(command + '\n' + ordinary);
    assert.deepEqual(events(document(result)), [['message', undefined], ['activate', 'Tray'], ['message', undefined], ['deactivate', 'Tray']]);
    assert.deepEqual(result.sourceMap['events.1'], origin(2));
    assert.deepEqual(result.sourceMap['events.1.to'], origin(2, 9));
    assert.deepEqual(result.sourceMap['events.3'], origin(3));
  });
}

test('turning automatic activation off preserves ordinary messages', () => {
  assert.deepEqual(events(document(compile('autoactivate off\n' + ordinary))), [['message', undefined], ['message', undefined]]);
});

test('a later off pause leaves an existing execution open', () => {
  const source = 'autoactivate on\nDesk -> Tray: Call\nautoactivate off\nTray --> Desk: Reply';
  assert.deepEqual(events(document(compile(source))), [['message', undefined], ['activate', 'Tray'], ['message', undefined]]);
});

test('turning autoactivation back on makes the existing call eligible for its reply close', () => {
  const source = 'autoactivate on\nDesk -> Tray: Call\nautoactivate off\nautoactivate on\nTray --> Desk: Reply';
  assert.deepEqual(events(document(compile(source))).at(-1), ['deactivate', 'Tray']);
});

test('a dashed asynchronous reply closes its own autoactivated sender', () => {
  const input = document(compile('autoactivate on\nDesk ->> Tray: Call\nTray -->> Desk: Reply'));
  assert.deepEqual(input.events.filter(event => event.type === 'message').map(row => row.kind), ['async', 'async']);
  assert.deepEqual(events(input).at(-1), ['deactivate', 'Tray']);
});

test('automatic execution roles use the semantic ends of reverse arrows', () => {
  const input = document(compile('autoactivate on\nDesk <- Tray: Call\nDesk --> Tray: Reply'));
  assert.deepEqual(events(input).filter(([kind]) => kind !== 'message'), [['activate', 'Desk'], ['deactivate', 'Desk']]);
});

test('an unmatched dashed message keeps its row without an execution warning', () => {
  const result = compile('autoactivate on\nDesk --> Tray: Orphan reply');
  assert.equal(document(result).events.length, 1);
  assert.deepEqual(result.diagnostics, []);
});

test('an automatic activation can inherit its literal fill from the message row', () => {
  const result = compile('autoactivate on\nDesk -> Tray #LightBlue: Call\nTray --> Desk: Reply');
  assert.deepEqual(document(result).events[1].style, {background: '#add8e6', fill: 'solid'});
  assert.deepEqual(result.sourceMap['events.1.style.background'], origin(2, 14));
});

test('an explicit execution shortcut suppresses automatic duplication', () => {
  const result = compile('autoactivate on\nDesk -> Tray ++: Explicit\nTray --> Desk --: End');
  assert.deepEqual(events(document(result)), [['message', undefined], ['activate', 'Tray'], ['message', undefined], ['deactivate', 'Tray']]);
});

test('a compound shortcut hands off one open execution before automatic reply', () => {
  const source = 'autoactivate on\nDesk -> Tray: Call\nTray -> Slot --++: Move\nSlot --> Desk: End';
  assert.deepEqual(events(document(compile(source))).filter(([kind]) => kind !== 'message'),
    [['activate', 'Tray'], ['deactivate', 'Tray'], ['activate', 'Slot'], ['deactivate', 'Slot']]);
});

for (const source of ['create Tray\nDesk -> Tray: Create', 'Desk -> Tray **: Create', 'create Desk -> Tray: Create']) {
  test(`the creation in ${JSON.stringify(source)} suppresses automatic execution`, () => {
    const input = document(compile('autoactivate on\n'+source));
    assert.deepEqual(events(input), [['message', undefined]]);
    assert.ok(input.events[0].lifecycle === 'create' || input.events[0].kind === 'create');
  });
}

test('outgoing boundary destruction ends the sender without opening an execution', () => {
  const input = document(compile('autoactivate on\nTray ->] !!: End'));
  assert.deepEqual(events(input), [['message', undefined], ['destroy', 'Tray']]);
});

test('automatically opened calls return in reverse activation order', () => {
  const input = document(compile('autoactivate on\nDesk -> Tray: Call\nTray -> Slot: Next\nreturn Inner\nreturn Outer'));
  assert.deepEqual(input.events.filter(e => e.kind === 'reply').map(e => [e.from, e.to]), [['Slot', 'Tray'], ['Tray', 'Desk']]);
  assert.deepEqual(events(input).filter(([kind]) => kind === 'deactivate'), [['deactivate', 'Slot'], ['deactivate', 'Tray']]);
});

test('an unmatched automatic reply consumes its pending call context', () => {
  const input = document(compile('autoactivate on\nDesk -> Tray: Call\nOther --> Desk: Noncall\nreturn Fallback'));
  assert.deepEqual(input.events.at(-1), {type: 'message', from: 'Desk', to: 'Other', label: 'Fallback', kind: 'reply'});
});

test('boundary autoactivation and reply closure use the one known participant', () => {
  const input = document(compile('autoactivate on\nTray ->]: Out\nTray <--]: In'));
  assert.deepEqual(events(input).filter(([kind]) => kind !== 'message'), [['activate', 'Tray'], ['deactivate', 'Tray']]);
});

test('a boundary creation warning leaves the automatic activation in effect', () => {
  const result = compile('autoactivate on\n[-> Tray **: Open');
  assert.deepEqual(events(document(result)), [['message', undefined], ['activate', 'Tray']]);
  assert.deepEqual(result.diagnostics.map(row => row.code), ['sequence-boundary-create-noop']);
});

test('a left self call retains its layout choice through automatic return', () => {
  const input = document(compile('autoactivate on\nDesk <- Desk: Call\nreturn Done'));
  assert.equal(input.events[2].selfLoopSide, 'left');
  assert.equal(input.events[3].type, 'deactivate');
});

test('an unknown autoactivation value points to its authored operand', () => {
  const result = compile('autoactivate maybe\nDesk -> Tray: Call');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'autoactivate expects on or off.');
  assert.deepEqual(result.diagnostics[0].location, origin(1, 14));
});

test('a cross-operand automatic execution selects displayed order', () => {
  const result = compile('autoactivate on\nalt ready\nDesk -> Tray: Call\nelse absent\nreturn Bye\nend');
  const input = document(result);
  assert.equal(input.executionOrder, 'display');
  assert.deepEqual(input.events[0].operands[1].events.map(row => row.type), ['message', 'deactivate']);
  assert.deepEqual(result.sourceMap.executionOrder, origin(2));
});

for (const renderer of rendererNames) {
  test(`${renderer} recovers the automatic example's nested execution spans`, async() => {
    const output = await render(fixture, {renderer, metadata: true});
    const { model } = extractDiagramMetadata(output.svg);
    assert.deepEqual(events(model).filter(([kind]) => kind !== 'message'),
      [['activate', 'Register'], ['activate', 'Audit'], ['deactivate', 'Audit'], ['deactivate', 'Register']]);
    assert.equal(output.layout.executions.find(span => span.participant === 'Register').style.background, '#add8e6');
  });
}
