import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const file = 'lifecycle-prefix.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-lifetime-prefixes.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const kind of ['create', 'destroy']) {
  for (const arrow of ['->', '<-']) {
    test(`${kind} binds the semantic receiving end of ${arrow}`, () => {
      const source = `${kind} Left ${arrow} Right: Adjust`;
      const result = compile(source);
      const input = document(result);
      const from = arrow === '->' ? 'Left' : 'Right';
      const to = arrow === '->' ? 'Right' : 'Left';
      assert.deepEqual(input.events[0], { type: 'message', from, to, kind, label: 'Adjust' });
      assert.deepEqual(input.participants.map(row => row.id), ['Left', 'Right']);
      assert.deepEqual(result.sourceMap['events.0.from'], origin(1, source.indexOf(from) + 1));
      assert.deepEqual(result.sourceMap['events.0.to'], origin(1, source.indexOf(to) + 1));
      assert.deepEqual(result.sourceMap['events.0'], origin(1));
    });
  }
}

for (const [kind, arrow] of [['create', '-->'], ['create', '->>'], ['create', '<<--'], ['destroy', '-->>']]) {
  test(`${kind} rejects the styled arrow spelling ${arrow}`, () => {
    const source = `${kind} Desk ${arrow} Tray: Adjust`;
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'Lifecycle messages use -> or <- after create or destroy.');
    assert.deepEqual(result.diagnostics[0].location, origin(1, source.indexOf(arrow) + 1));
  });
}

test('lifetime keywords can still act as ordinary message participants', () => {
  const input = document(compile('create -> Desk: Open\nDesk -> destroy: Read\ncreate <- Desk: Close'));
  assert.deepEqual(input.events.map(({ from, to, kind }) => [from, to, kind]), [
    ['create', 'Desk', 'sync'], ['Desk', 'destroy', 'sync'], ['Desk', 'create', 'sync'],
  ]);
});

test('bare numeric and Unicode identities are inferred on a lifetime message', () => {
  const result = compile('create 17 -> 倉庫: Allocate');
  const input = document(result);
  assert.deepEqual(input.participants.map(row => row.label), ['17', '倉庫']);
  assert.deepEqual([input.events[0].from, input.events[0].to], ['_participant_1', '_participant_2']);
  assert.deepEqual(result.sourceMap['events.0.from'], origin(1, 8));
});

test('quoted display identities follow the same lifetime message precedence', () => {
  const input = document(compile('create "Loading desk" -> "Archive slot": Allocate'));
  assert.deepEqual(input.participants.map(row => row.label), ['Loading desk', 'Archive slot']);
  assert.equal(input.events[0].kind, 'create');
});

test('a whole-message URL is retained beside a prefixed message', () => {
  const source = 'create Desk -> Tray [[guide]]: Allocate';
  const result = compile(source);
  assert.deepEqual(document(result).events[0].link, { href: 'guide' });
  assert.deepEqual(result.sourceMap['events.0.link'], origin(1, source.indexOf('[[') + 1));
});

test('an omitted boundary can keep the message URL and its physical origin', () => {
  const source = 'create Desk <- [[guide]]: Hand off';
  const result = compile(source);
  assert.deepEqual(document(result).events[0].from, { kind: 'boundary', side: 'right' });
  assert.deepEqual(result.sourceMap['events.0.from'], origin(1, source.indexOf('[[') + 1));
  assert.deepEqual(document(result).events[0].link, { href: 'guide' });
});

test('a lifetime message with a boundary receiver is rejected by canonical validation', () => {
  const source = 'destroy Desk ->]: Dispose';
  assert.deepEqual(document(compile(source)).events[0].to, { kind: 'boundary', side: 'right' });
  const checked = validate(source, { sourceName: file });
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.diagnostics.map(row => [row.code, row.path, row.location]),
    [['message-lifecycle-endpoint', 'events.0', origin(1)]]);
});

for (const kind of ['create', 'destroy']) {
  test(`a pending creation rejects a second lifetime action from ${kind}`, () => {
    const result = compile(`create Tray\n${kind} Desk -> Tray: Assign`);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'A message cannot combine a pending create directive with a lifetime shortcut.');
    assert.deepEqual(result.diagnostics[0].location, origin(2));
  });
}

test('a wrong receiving identity remains the first pending-creation diagnostic', () => {
  const result = compile('create Tray\ncreate Desk -> Other: Allocate');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'The first message after create must be received by Tray.');
});

test('a self creation preserves a warning at the sender occurrence', () => {
  const source = 'create Desk -> Desk: Allocate';
  const result = compile(source);
  assert.equal(document(result).lifetimePolicy, 'display');
  assert.deepEqual(result.sourceMap.lifetimePolicy, origin(1, 8));
  assert.ok(validate(source).diagnostics.some(row => row.code === 'uncreated-lifeline' && row.severity === 'warning'));
});

test('presence after destruction selects the shared display lifetime warning', () => {
  const source = 'create Desk -> Tray: Allocate\ndestroy Desk -> Tray: Dispose\nTray -> Desk: Retain';
  const result = compile(source);
  assert.equal(document(result).lifetimePolicy, 'display');
  assert.deepEqual(result.sourceMap.lifetimePolicy, origin(3));
  assert.ok(validate(source).diagnostics.some(row => row.code === 'destroyed-lifeline' && row.severity === 'warning'));

  const active = compile('Desk -> Tray: Read\nactivate Tray\ndestroy Desk -> Tray: Dispose\ndeactivate Tray');
  assert.deepEqual(document(active).events.map(event => event.type), ['message', 'activate', 'message']);
  assert.deepEqual(active.diagnostics.map(row => [row.code, row.location]), [['sequence-execution-noop', origin(4)]]);
});

test('a prefixed creation can stay local to a combined fragment operand', () => {
  const source = 'alt allowed\ncreate Desk -> Tray: Allocate\nelse denied\nDesk -> Other: Proceed\nend';
  const result = compile(source);
  const input = document(result);
  assert.equal(input.lifetimePolicy, undefined);
  assert.equal(input.events[0].operands[0].events[0].kind, 'create');
  assert.deepEqual(result.sourceMap['events.0.operands.0.events.0.from'], origin(2, 8));
});

test('a named envelope retains indented semantic endpoint locations', () => {
  const result = compile('@startuml Delivery\n  CREATE Desk -> Tray: Allocate\n@enduml');
  assert.equal(document(result).events[0].kind, 'create');
  assert.deepEqual(result.sourceMap['events.0.from'], origin(2, 10));
  assert.deepEqual(result.sourceMap['events.0.to'], origin(2, 18));
});

test('a shape word used as an adjacent left endpoint stays a message identity', () => {
  const input = document(compile('create actor->Tray: Allocate'));
  assert.deepEqual([input.events[0].from, input.events[0].to, input.events[0].kind], ['actor', 'Tray', 'create']);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws canonical creation and destruction from the runnable prefixes`, async () => {
    const rendered = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(rendered.svg);
    assert.deepEqual(model.events.filter(row => ['create', 'destroy'].includes(row.kind)).map(({ from, to, kind }) =>
      [from, to, kind]), [['Archive', 'Tray', 'create'], ['Clerk', 'Tray', 'destroy']]);
    assert.ok(rendered.svg.includes('Close the tray instance'));
  });
}
