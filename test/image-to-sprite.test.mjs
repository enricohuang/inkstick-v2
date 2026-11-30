import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText, imageToSprite, InlineImageError, render, rendererNames, spriteSource, svgToPng } from '@inkstick/core';

const artwork = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 6 1">' +
  '<path d="M0 0h1v1H0z" fill="#fff"/><path d="M1 0h1v1H1z" fill="#808080"/>' +
  '<path d="M2 0h1v1H2z" fill="#f00" opacity="0.5"/><path d="M3 0h1v1H3z" fill="#0f0"/>' +
  '<path d="M4 0h1v1H4z" fill="#00f"/></svg>';

for (const [levels, row] of [[4, '012133'], [8, '035377'], [16, '07B6EF']]) {
  test(`measures the original shade at ${levels} levels and accepts the same PNG pixels`, () => {
    const svg = imageToSprite(artwork, levels);
    const png = imageToSprite(svgToPng(artwork), levels);
    const expected = { kind: 'bitmap', width: 6, height: 1, levels, pixels: [row] };
    assert.deepEqual(svg, expected);
    assert.deepEqual(png, expected);
  });

  test(`replays both ${levels}-level sprite declaration forms through compact source`, async () => {
    const sprite = imageToSprite(artwork, levels);
    for (const compressed of [false, true]) {
      const declaration = spriteSource(sprite, { name: 'arrival_seal', compressed });
      const compiled = compileText(declaration + 'title Arrival <$arrival_seal>\nclass Dispatch');
      assert.equal(compiled.ok, true);
      assert.deepEqual(compiled.input.sprites.arrival_seal, sprite);
      for (const renderer of rendererNames) {
        assert.match((await render(compiled.input, { renderer })).svg, /data-sprite="arrival_seal"/);
      }
    }
  });
}

test('rejects unsupported palette depth, excessive bounds, and invalid declaration names', () => {
  assert.throws(() => imageToSprite(artwork, 3), RangeError);
  const wide = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1025 1"/>';
  assert.throws(() => imageToSprite(wide), error => error instanceof InlineImageError && error.unsupported);
  assert.throws(() => imageToSprite(svgToPng(wide)), RangeError);
  assert.throws(() => spriteSource(imageToSprite(artwork), { name: 'dock seal' }), RangeError);
});
