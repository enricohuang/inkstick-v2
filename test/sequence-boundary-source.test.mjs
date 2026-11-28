import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, validate } from '@inkstick/core';

const boundary = (side, short = false) => ({ kind: 'boundary', side, ...(short && { short }) });
const example = await readFile(new URL('../examples/sequence-boundaries.ink', import.meta.url), 'utf8');

test('omitted ends use their drawing side regardless of the arrow direction', () => {
  const model = parseText('Desk ->\n-> Desk\nDesk <-\n<- Desk');
  assert.deepEqual(model.participants.map(row => row.id), ['Desk']);
  assert.deepEqual(model.events.map(({ from, to }) => [from, to]), [
    ['Desk', boundary('right')], [boundary('left'), 'Desk'],
    [boundary('right'), 'Desk'], ['Desk', boundary('left')],
  ]);
});

test('brackets bind external sides while question marks shorten either end', () => {
  const model = parseText('[-> Desk\nDesk <--]\n?-> Desk\nDesk ->?\n?<- Desk\nDesk <-?');
  assert.deepEqual(model.events.map(({ from, to }) => [from, to]), [
    [boundary('left'), 'Desk'], [boundary('right'), 'Desk'],
    [boundary('left', true), 'Desk'], ['Desk', boundary('right', true)],
    ['Desk', boundary('left', true)], [boundary('right', true), 'Desk'],
  ]);
  assert.equal(model.events[1].kind, 'reply');
});

test('dashed asynchronous external messages preserve semantic kind and styling', () => {
  const [out, back] = parseText('Desk -->>? : Tell the courier\n[ <<-- Desk').events;
  assert.equal(out.kind, 'async');
  assert.deepEqual(out.notation, { line: 'dashed' });
  assert.equal(out.label, 'Tell the courier');
  assert.equal(back.kind, 'async');
  assert.equal(back.from, 'Desk');
  assert.deepEqual(back.to, boundary('left'));
});

test('a missing known participant has an actionable physical endpoint error', () => {
  for (const [line, column] of [['[->]', 4], ['->', 3], ['  [-> ?', 7], ['?->]', 4]]) {
    const result = validate('participant Desk\n' + line);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column });
    assert.match(result.diagnostics[0].message, /at least one participant/);
  }
});

test('a bracketed Component name keeps its literal caption outside Sequence context', () => {
  const diagram = parseText('[->]');
  assert.equal(diagram.type, 'component');
  assert.equal(diagram.nodes[0].label, '->');
});

test('nested external ends and captions point to authored tokens', () => {
  const result = compileText('alt Ready\n    Desk <--]: State\nend');
  assert.equal(result.ok, true);
  const path = 'events.0.operands.0.events.0';
  assert.deepEqual(result.sourceMap[path + '.from'], { line: 2, column: 13 });
  assert.deepEqual(result.sourceMap[path + '.to'], { line: 2, column: 5 });
  assert.deepEqual(result.sourceMap[path + '.label'], { line: 2, column: 16 });
});

test('a runnable boundary diagram preserves genuine lifelines in SVG', async () => {
  const model = parseText(example);
  assert.deepEqual(model.participants.map(row => row.id), ['Desk', 'Locker']);
  assert.equal(model.events.length, 5);
  const drawing = await render(example);
  assert.ok(drawing.svg.includes('Scan the pickup code'));
  assert.ok(drawing.svg.includes('Notify the courier'));
});
