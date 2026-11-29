import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'sequence-returns.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-return-directives.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

const reply = (from, to, label) => ({ type: 'message', kind: 'reply', from, to, label });
const close = participant => ({ type: 'deactivate', participant });

for (const [source, label] of [['return Done', 'Done'], ['return', ''], ['  RETURN Done', 'Done']]) {
  test(`the ${source.trim()} directive can reverse the latest message without an execution`, () => {
    const result = compile('Desk -> Tray: Call\n' + source);
    const input = document(result);
    assert.equal(input.events.length, 2);
    assert.deepEqual(input.events[1], reply('Tray', 'Desk', label));
    assert.deepEqual(result.sourceMap['events.1'], origin(2, source.trimStart() === source ? 1 : 3));
  });
}

for (const [source, line] of [['Desk -> Tray: Call\nactivate Tray', 3], ['Desk -> Tray ++: Call', 2]]) {
  test(`return closes the execution associated with ${source.replace('\n', ' and ')}`, () => {
    const result = compile(source + '\nreturn Done');
    const input = document(result);
    assert.deepEqual(input.events.slice(-2), [reply('Tray', 'Desk', 'Done'), close('Tray')]);
    assert.deepEqual(result.sourceMap['events.2'], origin(line));
    assert.deepEqual(result.sourceMap['events.3'], origin(line));
  });
}

test('nested return replies consume calls in reverse activation order', () => {
  const input = document(compile('Desk -> Tray ++: Call\nTray -> Slot ++: Next\nreturn Slot done\nreturn Tray done'));
  assert.deepEqual(input.events.slice(4), [
    reply('Slot', 'Tray', 'Slot done'), close('Slot'), reply('Tray', 'Desk', 'Tray done'), close('Tray'),
  ]);
});

test('a later ordinary message does not replace the active call', () => {
  const input = document(compile('Desk -> Tray ++: Call\nTray -> Slot: Next\nreturn Done'));
  assert.deepEqual(input.events.slice(-2), [reply('Tray', 'Desk', 'Done'), close('Tray')]);
});

test('explicit deactivation removes its latest call context', () => {
  const input = document(compile('Desk -> Tray ++: Call\nTray -> Slot ++: Next\ndeactivate Slot\nreturn Done'));
  assert.deepEqual(input.events.slice(-3), [close('Slot'), reply('Tray', 'Desk', 'Done'), close('Tray')]);
});

test('a destroyed execution drops its call and leaves the earlier call available', () => {
  const input = document(compile('Desk -> Tray ++: Call\nTray -> Slot ++: Next\ndestroy Slot\nreturn Done'));
  assert.deepEqual(input.events.slice(-3), [
    { type: 'destroy', participant: 'Slot' }, reply('Tray', 'Desk', 'Done'), close('Tray'),
  ]);
});

test('a left-facing call returns from its semantic receiver', () => {
  assert.deepEqual(document(compile('Desk <- Tray: Call\nreturn Done')).events[1], reply('Desk', 'Tray', 'Done'));
});

test('a left self call retains its loop side and original arrow location in the reply', () => {
  const result = compile('Desk <- Desk ++: Loop\nreturn Done');
  assert.deepEqual(document(result).events.slice(-2), [
    { ...reply('Desk', 'Desk', 'Done'), selfLoopSide: 'left' }, close('Desk'),
  ]);
  assert.deepEqual(result.sourceMap['events.1.selfLoopSide'], origin(1, 6));
  assert.deepEqual(result.sourceMap['events.2.selfLoopSide'], origin(1, 6));
  assert.deepEqual(result.sourceMap['events.2'], origin(2));
});

for (const [source, expected] of [
  ['[-> Tray ++: Call', reply('Tray', { kind:'boundary', side:'left' }, 'Done')],
  ['Tray ->] ++: Call', reply({ kind:'boundary', side:'right' }, 'Tray', 'Done')],
  ['Tray ->? ++: Call', reply({ kind:'boundary', side:'right' }, 'Tray', 'Done')],
]) {
  test(`return reverses the direction of an external call in ${source}`, () => {
    const input = document(compile(source + '\nreturn Done'));
    assert.deepEqual(input.events.slice(-2), [expected, close('Tray')]);
  });
}

test('return preserves decoded line breaks and caption hashes', () => {
  const result = compile('Desk -> Tray: Call\nreturn Confirm #literal\\nNext');
  assert.equal(document(result).events[1].label, 'Confirm #literal\nNext');
  assert.deepEqual(result.sourceMap['events.1.label'], origin(2, 8));
});

test('return resolves Unicode call names through their canonical identities', () => {
  const input = document(compile('受付 -> 倉庫 ++: Start\nreturn 確認'));
  assert.deepEqual(input.events.slice(-2), [reply('_participant_2', '_participant_1', '確認'), close('_participant_2')]);
});

test('an active call and its reply can span logical pages', () => {
  const input = document(compile('Desk -> Tray ++: Start\nnewpage Second\nreturn Done'));
  assert.deepEqual(input.events.slice(2), [
    { type:'page-break', title:'Second' }, reply('Tray', 'Desk', 'Done'), close('Tray'),
  ]);
});

test('return preserves the previously written word as a normal message endpoint', () => {
  const input = document(compile('return -> Tray: Call\nTray -> return: Continue'));
  assert.deepEqual(input.events.map(row => [row.from, row.to]), [['return','Tray'], ['Tray','return']]);
});

for (const [source, line] of [['return', 1], ['activate Tray\nreturn Done', 2], ['create Tray\nreturn Done\nDesk -> Tray: Later', 2]]) {
  test(`return without a usable call is diagnosed at row ${line} in ${JSON.stringify(source)}`, () => {
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'return needs a preceding message or an active call context.');
    assert.deepEqual(result.diagnostics[0].location, origin(line));
  });
}

test('a pending creation requires its receiving message before return', () => {
  const result = compile('Desk -> Other: Start\ncreate Tray\nreturn Done\nDesk -> Tray: Later');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'The pending creation needs its first receiving message before return.');
  assert.deepEqual(result.diagnostics[0].location, origin(3));
});

for (const renderer of rendererNames) {
  test(`${renderer} recovers both reply directions and closed executions in the example`, async () => {
    const output = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(output.svg);
    assert.deepEqual(model.events.slice(4), [
      reply('Ledger', 'Stock', 'Registered release numbers'), close('Ledger'),
      reply('Stock', 'Clerk', 'Approved release list'), close('Stock'),
    ]);
    assert.ok(output.layout.executions.every(span => span.start < span.end));
    assert.ok(output.svg.includes('Approved release list'));
  });
}
