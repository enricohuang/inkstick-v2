import assert from 'node:assert/strict';
import test from 'node:test';
import { svgSprite, validate } from '@inkstick/core';

const bitmap = { kind: 'bitmap', width: 2, height: 2, levels: 16, pixels: ['0F', 'F0'] };
const vector = svgSprite('<svg viewBox="0 0 8 4"/>');
const model = { type: 'class', textFormat: 'creole', sprites: { bitmap, vector }, nodes: [{ id: 'Hub', kind: 'class' }] };

test('a sized bitmap is validated while zero-size vectors remain valid', () => {
  const zero = validate({ ...model, title: 'Ready <$bitmap*0>' });
  assert.equal(zero.ok, false);
  assert.equal(zero.diagnostics[0].code, 'rich-text-syntax');
  assert.deepEqual(zero.diagnostics[0].textLocation, { line: 1, column: 7 });
  assert.equal(validate({ ...model, title: 'Ready <$vector*0>' }).ok, true);
  const large = validate({ ...model, title: '<size:20000><$vector></size>' });
  assert.equal(large.ok, false);
  assert.equal(large.diagnostics[0].code, 'rich-text-unsupported');
});

test('spread-out caption blocks and links locate only their missing sprite runs', () => {
  const result = validate({ ...model, title: '== Gate <$Bitmap>\n|done|<$other>|\n[[https://example.org/loading View <$missing>]]' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.map(({ code, textLocation }) => [code, textLocation]), [
    ['rich-sprite-missing', { line: 1, column: 9 }],
    ['rich-sprite-missing', { line: 2, column: 7 }],
    ['rich-sprite-missing', { line: 3, column: 36 }],
  ]);
});

test('compact source reports the same missing name at its original display column', () => {
  const source = 'sprite $seal {\n  FF\n}\ntitle\nOkay <$seal>\nUnknown <$Seal>\nend title\nclass Hub';
  const result = validate(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.map(({ code, path, location }) => [code, path, location]), [
    ['rich-sprite-missing', 'title', { line: 6, column: 9 }],
  ]);
});
