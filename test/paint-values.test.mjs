import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  backgroundIsDark, ColorSchema, colorHex, namedColorNames, normalizeColor, paletteColorNames,
  PaintError, parseBackgroundPaint, parseTextColor, resolveTextColor, validate,
} from '@inkstick/core';

test('public color names, hexadecimal shorthands and source aliases are available', () => {
  assert.ok(namedColorNames.includes('rebeccapurple'));
  assert.deepEqual(paletteColorNames, ['blue', 'green', 'violet', 'orange', 'red', 'yellow', 'gray']);
  assert.equal(normalizeColor('#aBc'), '#aaBBcc');
  assert.equal(colorHex('RebeccaPurple'), '#663399');
  assert.equal(colorHex('#Application'), '#c2f0ff');
  assert.equal(ColorSchema.safeParse('application').success, false);
  const compiled = validate('skinparam ArrowColor Application\nclass Desk\nclass Records\nDesk --> Records: filed');
  assert.ok(compiled.ok);
  assert.equal(compiled.diagram.styleRules[0].style.color, '#c2f0ff');
});

test('public gradient parsing returns reusable JSON and typed source offsets', () => {
  assert.equal(parseBackgroundPaint('AbCdEf'), undefined);
  assert.equal(parseBackgroundPaint('Blue', true), '#0000ff');
  assert.deepEqual(parseBackgroundPaint('#d3742f|#315d98', false, { allowStopHash: true }),
    { kind: 'linear-gradient', from: '#d3742f', to: '#315d98', direction: 'horizontal' });
  assert.throws(() => parseBackgroundPaint('#d3742f|#315d98'), error =>
    error instanceof PaintError && error.offset === 8 && !error.unsupported);
  assert.throws(() => parseBackgroundPaint('teal|unknown'), error =>
    error instanceof PaintError && error.offset === 5 && error.unsupported);
});

test('foreground contrast uses source-over-white compositing and measured paint categories', () => {
  const conditional = parseTextColor('#?black:white');
  assert.deepEqual(conditional, { kind: 'conditional-color', light: '#000000', dark: '#ffffff' });
  assert.equal(parseTextColor('red|#aabcdd'), '#ff0000');
  assert.equal(parseTextColor('##transparent'), undefined);
  assert.equal(parseTextColor('?red'), '#ffffff');
  assert.equal(backgroundIsDark('#7f7f7f'), true);
  assert.equal(backgroundIsDark('#808080'), false);
  assert.equal(backgroundIsDark('#00000000'), false);
  assert.equal(backgroundIsDark('#000000ff'), true);
  assert.equal(resolveTextColor(conditional, '#fff'), '#000000');
  assert.equal(resolveTextColor(conditional, parseBackgroundPaint('white|white')), '#ffffff');
});

test('the public paint example runs using the SDK entry point', async () => {
  const script = fileURLToPath(new URL('../examples/paint-values.mjs', import.meta.url));
  const { stdout } = await promisify(execFile)(process.execPath, [script]);
  const paint = JSON.parse(stdout);
  assert.equal(paint.headingOnBackground, '#ffffff');
  assert.deepEqual(paint.background, { kind: 'linear-gradient', from: 'aliceblue', to: '#315a85', direction: 'horizontal' });
});
