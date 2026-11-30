import assert from 'node:assert/strict';
import test from 'node:test';
import { spriteFootprint, spritePixelPaint, spriteReference, svgSprite } from '@inkstick/core';

const bitmap = { kind: 'bitmap', width: 7, height: 5, levels: 16, pixels: Array(5).fill('0000000') };
const vector = svgSprite('<svg viewBox="0 0 7 5"/>');

test('short and grouped modifiers normalize scale and tint without swallowing literal spellings', () => {
  assert.deepEqual(spriteReference('#navy$派送*1.5'), { name: '派送', scale: 1.5, color: '#000080' });
  assert.deepEqual(spriteReference('$mark,scale=0.25,color=teal'), { name: 'mark', scale: 0.25, color: '#008080' });
  assert.equal(spriteReference('$mark{color=navy,scale=2}'), undefined);
  assert.throws(() => spriteReference('$mark,color=unknown-paint'), /Invalid sprite color/);
});

test('bitmap footprints retain whole pixels and vector footprints preserve fractional extents', () => {
  const reference = spriteReference('$mark{scale=0.25}');
  assert.deepEqual(spriteFootprint(bitmap, reference, 19.5), { width: 3, height: 2 });
  assert.deepEqual(spriteFootprint(vector, reference, 19.5), { width: 2.625, height: 1.875 });
  assert.deepEqual(spriteFootprint(bitmap, { ...reference, scale: 0.001 }, 13), { width: 1, height: 1 });
  assert.throws(() => spriteReference('$mark*0'), /greater than zero/);
  assert.deepEqual(spriteFootprint(vector, spriteReference('$mark*0', true), 13), { width: 0, height: 0 });
  assert.throws(() => spriteFootprint(vector, { ...reference, scale: 2000 }, 13), /exceeds 8192/);
});

test('pixel tint and alpha are calculated independently', () => {
  assert.deepEqual(spritePixelPaint(0, 8, '#42658280'), { fill: '#ffffff', opacity: 0 });
  assert.deepEqual(spritePixelPaint(2, 8, '#42658280'), { fill: '#c9d3dc', opacity: 128 / 255 });
  assert.deepEqual(spritePixelPaint(7, 8, '#42658280'), { fill: '#426582', opacity: 128 / 255 });
  assert.equal(spritePixelPaint(1, 8, '#42658280').opacity, (145 / 255) * (128 / 255));
});
