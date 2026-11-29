import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const sample = await readFile(new URL('../examples/sequence-band-paint-source.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray: Verify receipt';
const reply = 'Tray --> Desk: Confirm signature';
const source = (...lines) => lines.join('\n') + '\n';
const frame = (opening, divider) => source(opening, send, divider, reply, 'end');
const pink = { background: '#ffc0cb', fill: 'solid' };

test('a spaced else swatch belongs to the following CombinedFragment operand', () => {
  const value = parseSequenceText(frame('alt Ready', 'else #pink Waiting'));
  assert.equal(value.events[0].operands[0].style, undefined);
  assert.deepEqual(value.events[0].operands[1].style, pink);
  assert.equal(value.events[0].operands[1].guard, 'Waiting');
});

test('a spaced else swatch can paint a bare visual section', () => {
  const value = parseSequenceText(frame('group Review', 'else #pink'));
  assert.deepEqual(value.events[0].events[1], { type: 'section', label: '', style: pink });
});

test('partition gradients decode and ordinary gradient-shaped captions remain visible', () => {
  const first = parseSequenceText(frame('partition Review', 'else #red-blue Check')).events[0].events[1];
  assert.deepEqual(first.style, { fill: 'solid', background: {
    kind: 'linear-gradient', from: 'red', to: 'blue', direction: 'vertical',
  } });
  assert.equal(first.label, 'Check');
  const second = parseSequenceText(frame('group Review', 'else #red-blue Check')).events[0].events[1];
  assert.deepEqual(second, { type: 'section', label: '#red-blue Check' });
});

test('an expanded band swatch and its following label keep separate physical origins', () => {
  const line = '  else $tone Waiting';
  const input = source('!procedure $file($tone)', 'alt Ready', send, line, reply, 'end', '!endprocedure', '$file("#pink")');
  const result = compileText(input, { sourceName: 'bands.ink' });
  assert.ok(result.ok);
  for (const [field, token] of [['style.background', '$tone'], ['guard', 'Waiting']]) {
    assert.deepEqual(result.sourceMap['events.0.operands.1.' + field], {
      line: 4, column: line.indexOf(token) + 1, file: 'bands.ink',
      expansionTrace: [{ line: 8, column: 1, file: 'bands.ink' }],
    });
  }
});

test('the color diagnostics point to the attached marker and an unknown color', () => {
  for (const [line, column, message] of [
    ['else#pink Waiting', 5, 'Expected a sequence message arrow.'],
    ['else #unsupportedTone Waiting', 6, 'Unknown sequence fill color "#unsupportedTone".'],
  ]) {
    const result = validate(frame('group Review', line), { sourceName: 'bands.ink' });
    assert.equal(result.ok, false);
    assert.deepEqual(result.diagnostics.map(item => [item.message, item.location]), [
      [message, { line: 3, column, file: 'bands.ink' }],
    ]);
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} renders painted else bands through the canonical example`, async () => {
    const options = { renderer, metadata: false };
    const drawing = await render(sample, options);
    assert.equal(drawing.svg, (await render(parseSequenceText(sample), options)).svg);
    assert.deepEqual(drawing.layout.rows.map(row => row.number), [7, 8, 9, 10]);
    assert.deepEqual(drawing.layout.frames.map(display => display.guards.at(-1).style.background), ['#ffc0cb', '#90ee90']);
    assert.ok(drawing.svg.includes('#ffc0cb') && drawing.svg.includes('#90ee90'));
  });
}
