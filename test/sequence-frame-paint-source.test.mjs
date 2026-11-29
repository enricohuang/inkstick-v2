import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const sample = await readFile(new URL('../examples/sequence-frame-paint-source.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray: Verify the signature';
const source = (...lines) => lines.join('\n') + '\n';
const wrapped = (opening) => source(opening, send, 'end');
const style = (background) => ({ background, fill: 'solid' });

for (const [opening, tab, body] of [
  ['group#gold Receipt', '#ffd700', undefined],
  ['group #aliceblue Receipt', undefined, '#f0f8ff'],
  ['group#Gold #AliceBlue Receipt [Audit]', '#ffd700', '#f0f8ff'],
  ['partition#A #8f1 Receipt [Audit]', '#AAAAAA', '#88ff11'],
  ['alt#12345680 #ffcc7788 Confirmed', '#12345680', '#ffcc7788'],
]) {
  test(`${opening} keeps the tab and body paint fields independent`, () => {
    const [event] = parseSequenceText(wrapped(opening)).events;
    assert.deepEqual(event.headerStyle, tab ? style(tab) : undefined);
    assert.deepEqual(event.style, body ? style(body) : undefined);
  });
}

test('full-width partition paint accepts a literal gradient and ordinary body spelling stays visible', () => {
  const parsed = parseSequenceText(wrapped(String.raw`partition#red|blue #white\black Receipt`));
  const [partition] = parsed.events;
  assert.deepEqual(partition.headerStyle, style({ kind: 'linear-gradient', from: 'red', to: 'blue', direction: 'horizontal' }));
  assert.deepEqual(partition.style, style({ kind: 'linear-gradient', from: 'white', to: 'black', direction: 'diagonal-up' }));
  const [group] = parseSequenceText(wrapped('group #red-blue Receipt')).events;
  assert.deepEqual([group.label, group.style], ['#red-blue Receipt', undefined]);
});

test('primary caption, secondary caption and both swatches retain their columns', () => {
  const line = '  group#Gold #AliceBlue Receipt [Audit]';
  const result = compileText(wrapped(line), { sourceName: 'colors.ink' });
  assert.ok(result.ok);
  for (const [suffix, token] of [
    ['headerStyle.background', '#Gold'], ['style.background', '#AliceBlue'], ['label', 'Receipt'], ['secondaryLabel', 'Audit'],
  ]) {
    assert.deepEqual(result.sourceMap['events.0.' + suffix], { line: 1, column: line.indexOf(token) + 1, file: 'colors.ink' });
  }
});

test('an expanded color resolves to the procedure body and retains the call origin', () => {
  const line = '  group$color #aliceblue Review';
  const input = source('!procedure $receive($color)', line, send, 'end', '!endprocedure', '$receive("#gold")');
  const result = compileText(input, { sourceName: 'colors.ink' });
  assert.ok(result.ok);
  const swatch = result.sourceMap['events.0.headerStyle.background'];
  assert.deepEqual(swatch, { line: 2, column: line.indexOf('$color') + 1, file: 'colors.ink',
    expansionTrace: [{ line: 6, column: 1, file: 'colors.ink' }] });
});

test('a located gradient error identifies its frame swatch or the unknown stop', () => {
  const ordinary = validate(wrapped('group#red-blue Receipt'), { sourceName: 'colors.ink' });
  const partition = validate(wrapped('partition #red-missingStop Receipt'), { sourceName: 'colors.ink' });
  assert.deepEqual(ordinary.diagnostics.map(({ code, location }) => [code, location]), [
    ['text-syntax', { line: 1, column: 6, file: 'colors.ink' }],
  ]);
  assert.deepEqual(partition.diagnostics.map(({ code, location }) => [code, location]), [
    ['text-unsupported', { line: 1, column: 16, file: 'colors.ink' }],
  ]);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the compact swatches through canonical frames`, async () => {
    const model = parseSequenceText(sample);
    const options = { renderer, metadata: false };
    const image = await render(sample, options);
    assert.equal(image.svg, (await render(model, options)).svg);
    assert.deepEqual(image.layout.frames.map(frame => frame.operator), ['group', 'alt', 'partition']);
    for (const color of ['#ffd700', '#f0f8ff', '#fff8dc', '#ff0000', '#0000ff']) assert.ok(image.svg.includes(color), color);
    assert.ok(image.svg.includes('<linearGradient'));
  });
}
