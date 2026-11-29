import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'execution-paints.ink';
const compile = body => compileText('participant Desk\nparticipant Tray\n' + body, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-inline-execution-paints.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [color, expected] of [
  ['#red', '#ff0000'], ['#abc', '#aabbcc'], ['#11223344', '#11223344'],
  ['#LightBlue', '#add8e6'], ['#black', '#000000'],
]) {
  test(`a shortcut activation can paint its span with ${color}`, () => {
    const source = `Desk -> Tray ++ ${color}: Allocate`;
    const result = compile(source);
    const input = document(result);
    assert.equal(input.events[0].style, undefined);
    assert.deepEqual(input.events[1], { type: 'activate', participant: 'Tray', style: { background: expected, fill: 'solid' } });
    assert.deepEqual(result.sourceMap['events.1.style.background'], origin(3, source.indexOf(color) + 1));
    assert.deepEqual(result.sourceMap['events.1.shortcuts'], origin(3, source.indexOf('++') + 1));
  });
}

test('adjacent shorthand and paint still resolve the same receiver', () => {
  const input = document(compile('Desk -> Tray++#abc: Allocate'));
  assert.equal(input.events[0].to, 'Tray');
  assert.equal(input.events[1].style.background, '#aabbcc');
});

for (const tail of ['#red [[guide]]', '[[guide]] #red']) {
  test(`a whole-message URL can accompany ${tail}`, () => {
    const source = `Desk -> Tray ++ ${tail}: Allocate`;
    const result = compile(source);
    const input = document(result);
    assert.deepEqual(input.events[0].link, { href: 'guide' });
    assert.equal(input.events[1].style.background, '#ff0000');
    assert.deepEqual(result.sourceMap['events.0.link'], origin(3, source.indexOf('[[') + 1));
    assert.deepEqual(result.sourceMap['events.1.style.background'], origin(3, source.indexOf('#') + 1));
  });
}

test('a second message URL points to its own opening bracket through paint', () => {
  const source = 'Desk -> Tray ++ [[one]] #red [[two]]: Bad';
  const result = compile(source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'A message has two element links.');
  assert.deepEqual(result.diagnostics[0].location, origin(3, source.indexOf('[[two]]') + 1));
});

for (const [value, code, message] of [
  ['#UnfamiliarColor', 'text-syntax', 'Unknown sequence fill color "#UnfamiliarColor".'],
  ['#red/blue', 'text-syntax', 'This sequence fill does not accept source gradients in the pinned native grammar.'],
  ['#?', 'text-unsupported', 'Conditional font colors require the shared style context.'],
]) {
  test(`an unsupported execution paint ${value} points to its token`, () => {
    const source = `Desk -> Tray ++ ${value}: Allocate`;
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.deepEqual([result.diagnostics[0].code, result.diagnostics[0].message], [code, message]);
    assert.deepEqual(result.diagnostics[0].location, origin(3, source.indexOf(value) + 1));
  });
}

for (const [suffix, lifecycle, warnings] of [
  ['', undefined, []], ['--', undefined, ['sequence-execution-noop']], ['**', 'create', []], ['!!', 'destroy', []],
]) {
  test(`the placement of a paint after ${suffix || 'a bare message'} preserves its other behavior`, () => {
    const result = compile(`Desk -> Tray ${suffix} #red: Update`);
    const input = document(result);
    assert.equal(input.events.length, 1);
    assert.equal(input.events[0].style, undefined);
    assert.equal(input.events[0].lifecycle, lifecycle);
    assert.deepEqual(result.diagnostics.map(row => row.code), warnings);
  });
}

for (const suffix of ['--++', '++--']) {
  test(`the ${suffix} paint belongs to its new activation`, () => {
    const input = document(compile(`Desk -> Tray ++\nTray -> Slot ${suffix} #LightGreen: Pass`));
    const last = input.events.slice(-2);
    const opened = last.find(row => row.type === 'activate');
    const closed = last.find(row => row.type === 'deactivate');
    assert.deepEqual(opened, { type: 'activate', participant: 'Slot', style: { background: '#90ee90', fill: 'solid' } });
    assert.deepEqual(closed, { type: 'deactivate', participant: 'Tray' });
    assert.equal(last[0].type, suffix === '--++' ? 'deactivate' : 'activate');
  });
}

test('a boundary activation can paint its single known participant', () => {
  const input = document(compile('Desk <-] ++ #red: Start'));
  assert.deepEqual(input.events[0].from, { kind: 'boundary', side: 'right' });
  assert.deepEqual(input.events[1], { type: 'activate', participant: 'Desk', style: { background: '#ff0000', fill: 'solid' } });
});

test('a pending receiving creation and its painted activation keep separate origins', () => {
  const result = compile('create Tray\nDesk -> Tray ++ #red: Allocate');
  const input = document(result);
  assert.equal(input.events[0].lifecycle, 'create');
  assert.equal(input.events[1].style.background, '#ff0000');
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(3));
  assert.deepEqual(result.sourceMap['events.1.style.background'], origin(4, 17));
});

test('a prefixed lifetime message retains its canonical kind when paint is present', () => {
  const input = document(compile('create Desk -> Tray #red: Allocate'));
  assert.equal(input.events[0].kind, 'create');
  assert.equal(input.events[0].style, undefined);
});

test('a hash following the caption colon stays in the display label', () => {
  const input = document(compile('Desk -> Tray ++: Hash #red in the caption'));
  assert.equal(input.events[0].label, 'Hash #red in the caption');
  assert.equal(input.events[1].style, undefined);
});

for (const renderer of rendererNames) {
  test(`${renderer} paints and recovers both inline execution fills`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.events.filter(row => row.type === 'activate').map(row => row.style.background),
      ['#add8e6', '#90ee90']);
    assert.deepEqual(result.layout.executions.map(span => span.style.background), ['#add8e6', '#90ee90']);
  });
}
