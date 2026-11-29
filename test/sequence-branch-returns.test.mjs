import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const file = 'branch-returns.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-branch-returns.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

function replies(events) {
  return events.flatMap(event => {
    if (event.type === 'fragment') return event.operands.flatMap(operand => replies(operand.events));
    return event.type === 'message' && event.kind === 'reply'
      ? [[event.from, event.to, event.label]] : [];
  });
}

const call = 'Desk -> Tray: Call';
const active = 'Desk -> Tray ++: Call';
const aux = 'Tray -> Slot: Auxiliary';
const opened = 'Tray -> Slot ++: Auxiliary';

for (const [name, source, expected] of [
  ['a sibling return uses the enclosing message', `${call}\nalt Load\n${aux}\nelse Unavailable\nreturn Back\nend`,
    [['Tray','Desk','Back']]],
  ['an ordinary return inside each branch keeps its own preceding message', `${call}\nalt Load\n${aux}\nreturn First\nelse Unavailable\nreturn Back\nend`,
    [['Slot','Tray','First'],['Tray','Desk','Back']]],
  ['a return after a frame uses the last displayed branch message when no call remains', `${call}\nalt Load\n${aux}\nelse Unavailable\nDesk -> Other: Ask\nend\nreturn Back`,
    [['Other','Desk','Back']]],
  ['balanced nested branch calls leave the enclosing execution available', `${active}\nalt Load\n${opened}\nreturn Loaded\nelse Wait\nTray -> Other ++: Request\nreturn Sent\nend\nreturn Complete`,
    [['Slot','Tray','Loaded'],['Other','Tray','Sent'],['Tray','Desk','Complete']]],
  ['a completed branch activation still leaves the incoming context to its sibling', `${call}\nalt Load\n${opened}\nreturn Loaded\nelse Wait\nreturn Denied\nend`,
    [['Slot','Tray','Loaded'],['Tray','Desk','Denied']]],
  ['a balanced opt keeps the latest branch reply as a displayed message', `${call}\nopt Load\n${opened}\nreturn Loaded\nend\nreturn Back`,
    [['Slot','Tray','Loaded'],['Tray','Slot','Back']]],
  ['nested sibling returns each recover their own entry context', `${call}\nalt outer\n${aux}\nalt inside\nSlot -> Check: Audit\nelse Rejected\nreturn Inner Back\nend\nelse Alternate\nreturn Outer Back\nend`,
    [['Slot','Tray','Inner Back'],['Tray','Desk','Outer Back']]],
  ['a parallel operand initializes its own return context', `${call}\npar Read\n${aux}\nelse Record\nreturn Back\nend`,
    [['Tray','Desk','Back']]],
  ['a strict frame retains operand-local compact return context', `${call}\nstrict Read\n${aux}\nelse Record\nreturn Back\nend`,
    [['Tray','Desk','Back']]],
  ['a return followed by a root return preserves the resolved final message', `${call}\nalt Load\n${aux}\nelse Rejected\nreturn Denied\nend\nreturn Ack`,
    [['Tray','Desk','Denied'],['Desk','Tray','Ack']]],
  ['a named source envelope keeps the operand-local response', `@startuml Audit\n${call}\nalt Load\n${aux}\nelse Rejected\nreturn Denied\nend\n@enduml`,
    [['Tray','Desk','Denied']]],
  ['a preprocessed return label belongs to the same local response', `${call}\n!$label="Denied by file"\nalt Load\n${aux}\nelse Rejected\nreturn $label\nend`,
    [['Tray','Desk','Denied by file']]],
]) {
  test(name, () => {
    const result = compile(source);
    const input = document(result);
    assert.equal(input.executionOrder, undefined);
    assert.deepEqual(replies(input.events), expected);
    assert.deepEqual(result.diagnostics, []);
  });
}

for (const [name, source, line, expected, lifetimeLine] of [
  ['a missing operand-local call uses displayed order', `alt Load\n${call}\nelse Unavailable\nreturn Back\nend`, 1,
    [['Tray','Desk','Back']]],
  ['a call can remain active across displayed alternatives', `alt Load\n${active}\nelse Unavailable\nreturn Back\nend`, 1,
    [['Tray','Desk','Back']]],
  ['a branch closing an outside execution uses displayed order', `${active}\nalt Load\nreturn First\nelse Unavailable\nreturn Back\nend`, 2,
    [['Tray','Desk','First'],['Desk','Tray','Back']]],
  ['a return uses displayed order even after a logical page break', `${active}\nalt Load\n${opened}\nreturn Loaded\nelse Rejected\nnewpage Denied\nreturn Denied\nend`, 2,
    [['Slot','Tray','Loaded'],['Tray','Desk','Denied']]],
  ['a displayed reply may follow a received pending creation', 'create Tray\nalt Ready\nDesk -> Tray: Create\nelse Absent\nreturn Back\nend', 2,
    [['Tray','Desk','Back']], 5],
  ['later fallback replies observe the displayed result after a cross-operand close', `${call}\nalt Load\n${opened}\nelse Rejected\nreturn Denied\nend\nreturn Ack`, 2,
    [['Slot','Tray','Denied'],['Tray','Slot','Ack']]],
]) {
  test(name, () => {
    const result = compile(source);
    const input = document(result);
    assert.equal(input.executionOrder, 'display');
    assert.deepEqual(replies(input.events), expected);
    assert.deepEqual(result.sourceMap.executionOrder, origin(line));
    assert.deepEqual(result.diagnostics.map(row => row.code), ['sequence-display-executions']);
    if (lifetimeLine !== undefined) {
      const diagnostic = validate(source, { sourceName: file }).diagnostics.find(row => row.code === 'sequence-lifetime-view');
      assert.deepEqual(diagnostic?.location, origin(lifetimeLine));
    }
  });
}

test('a sibling note before return uses the operand entry message', () => {
  const input = document(compile(`${call}\nalt Load\n${aux}\nelse Rejected\nnote right: Detail\nreturn Denied\nend`));
  const events = input.events[1].operands[1].events;
  assert.deepEqual(events[0].over, ['Desk','Tray']);
  assert.deepEqual(replies(events), [['Tray','Desk','Denied']]);
});

test('a sibling note after return uses the local reply endpoints', () => {
  const input = document(compile(`${call}\nalt Load\n${aux}\nelse Rejected\nreturn Denied\nnote right: Detail\nend`));
  assert.deepEqual(input.events[1].operands[1].events[1].over, ['Tray','Desk']);
});

test('operand entry preserves a left self loop and its original source arrow', () => {
  const result = compile('Desk <- Desk: Loop\nalt Check\nDesk -> Tray: Regular\nelse Other\nreturn Confirmed\nend');
  assert.equal(document(result).events[1].operands[1].events[0].selfLoopSide, 'left');
  assert.deepEqual(result.sourceMap['events.1.operands.1.events.0.selfLoopSide'], origin(1, 6));
});

test('an implicit frame end retains the local return and reports its opener', () => {
  const result = compile(`${call}\nalt Load\n${aux}\nelse Rejected\nreturn Denied`);
  assert.deepEqual(replies(document(result).events), [['Tray','Desk','Denied']]);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]), [['sequence-implicit-fragment-end',origin(2)]]);
});

for (const renderer of rendererNames) {
  test(`${renderer} recovers balanced branch replies and the enclosing call`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.equal(model.executionOrder, undefined);
    assert.deepEqual(replies(model.events), [
      ['Ledger','Register','Review recorded'], ['Queue','Register','Review scheduled'], ['Register','Clerk','Release state confirmed'],
    ]);
    assert.ok(result.svg.includes('Release state confirmed'));
  });
}
