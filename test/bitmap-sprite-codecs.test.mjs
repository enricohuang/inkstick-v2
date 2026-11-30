import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BitmapSpriteSchema, decodeSpriteData, encodeSpriteData, maxSprites,
  SpriteSchema, SpritesSchema, svgSprite,
} from '@inkstick/core';

const marker = { kind: 'bitmap', width: 3, height: 4, levels: 4, pixels: ['012', '302', '130', '203'] };

test('four-level rows pack top to bottom and zero-fill an omitted final group', () => {
  assert.deepEqual(encodeSpriteData(marker), ['DJe', 'W0m']);
  assert.deepEqual(decodeSpriteData(3, 4, 4, ['DJe', 'W0m']), marker);
  assert.deepEqual(decodeSpriteData(3, 4, 4, ['DJe']).pixels, ['012', '302', '130', '000']);
});

test('eight- and sixteen-level rows round-trip in both encodings', () => {
  for (const [levels, pixels] of [[8, ['1724', '6340', '0571']], [16, ['1F24', 'B6A0', '09E7']]]) {
    const bitmap = { kind: 'bitmap', width: 4, height: 3, levels, pixels };
    for (const zipped of [false, true]) {
      const rows = encodeSpriteData(bitmap, zipped);
      assert.deepEqual(decodeSpriteData(4, 3, levels, rows, zipped), bitmap);
    }
  }
});

test('row validation, gray levels, and bounded inflation report their specific failure', () => {
  assert.equal(BitmapSpriteSchema.safeParse({ ...marker, pixels: ['01', '302', '130', '203'] }).success, false);
  const highLevels = encodeSpriteData({ kind: 'bitmap', width: 2, height: 2, levels: 16, pixels: ['0F', '80'] }, true);
  assert.throws(() => decodeSpriteData(2, 2, 4, highLevels, true), /gray levels/);
  assert.throws(() => decodeSpriteData(1, 1, 16, highLevels, true), /corrupt or exceeds/);
  assert.throws(() => decodeSpriteData(3, 4, 4, ['!']), /invalid pixel character/);
});

test('a mixed resource collection enforces both count and total viewport area', () => {
  const vector = svgSprite('<svg viewBox="0 0 800 700"/>');
  assert.equal(SpriteSchema.parse(vector).kind, 'svg');
  assert.equal(SpritesSchema.safeParse({ marker, vector }).success, true);
  assert.equal(SpritesSchema.safeParse({ marker, wide: vector, tall: vector }).success, false);
  const tooMany = Object.fromEntries(Array.from({ length: maxSprites + 1 }, (_, index) => [`marker${index}`, marker]));
  assert.equal(SpritesSchema.safeParse(tooMany).success, false);
});
