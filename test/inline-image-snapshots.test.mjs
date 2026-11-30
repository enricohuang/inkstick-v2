import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  InlineImageError, ImagesSchema, InlineImageSchema, RasterImageSchema, inlineImage, maxInlineImages, svgToPng,
} from '@inkstick/core';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 6"><path d="M1 1h6v4H1z" fill="#2a6b8c"/></svg>';
const png = svgToPng(svg);

test('a raster snapshot preserves the encoded bytes and format-specific viewport', () => {
  // JPEG and GIF fixtures are original 5 × 4 test images.
  const expected = [
    ['image/png', png, 8, 6],
    ['image/jpeg', readFileSync(new URL('./fixtures/inline-image/dock.jpg', import.meta.url)), 5, 4],
    ['image/gif', readFileSync(new URL('./fixtures/inline-image/dock.gif', import.meta.url)), 5, 4],
  ];
  for (const [mediaType, bytes, width, height] of expected) {
    const snapshot = inlineImage(bytes);
    assert.deepEqual(snapshot, { kind: 'raster', mediaType, width, height, data: bytes.toString('base64') });
    assert.deepEqual(RasterImageSchema.parse(snapshot), snapshot);
  }
});

test('data URLs preserve raster bytes and reuse the static SVG snapshot', () => {
  assert.deepEqual(inlineImage('data:image/jpeg;base64,' + png.toString('base64')), inlineImage(png));
  assert.deepEqual(inlineImage('data:image/svg+xml,' + encodeURIComponent(svg)), inlineImage(svg));
  assert.throws(() => inlineImage('data:image/png;base64,AB=='), InlineImageError);
  assert.throws(() => inlineImage('data:image/svg+xml,%GG'), /percent encoding/);
});

test('raster metadata must match its payload, and named resources remain bounded', () => {
  const image = inlineImage(png);
  assert.equal(InlineImageSchema.safeParse({ ...image, width: 7 }).success, false);
  assert.equal(ImagesSchema.safeParse({ png: image, vector: inlineImage(svg) }).success, true);
  const many = Object.fromEntries(Array.from({ length: maxInlineImages + 1 }, (_, index) => [`dock${index}`, image]));
  assert.equal(ImagesSchema.safeParse(many).success, false);
  const invalid = Buffer.from(png);
  invalid[29] ^= 1;
  assert.throws(() => inlineImage(invalid), /IHDR chunk has an invalid CRC/);
});
