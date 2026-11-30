import assert from 'node:assert/strict';
import test from 'node:test';
import { imageFootprint, imageReference, inlineImage, InlineImageError, svgToPng } from '@inkstick/core';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 4"><path d="M0 0h5v4H0z"/></svg>';
const raster = inlineImage(svgToPng(svg));
const vector = inlineImage(svg);

test('an explicitly quoted source keeps whitespace and the numeric scale', () => {
  assert.deepEqual(imageReference('img:"dock map.svg"{scale=.5}'), { source: 'dock map.svg', scale: 0.5 });
  assert.deepEqual(imageReference('img src=dock.svg'), { source: 'dock.svg', scale: 1 });
  assert.equal(imageReference('IMG:dock.svg'), undefined);
  assert.equal(imageReference('img:dock.svg{color=navy}'), undefined);
  assert.equal(imageReference('img:dock map.svg'), undefined);
});

test('a raster rounds its viewport and a static SVG keeps the fractional extent', () => {
  const reference = imageReference('img:gate.png{scale=0.5}');
  assert.deepEqual(imageFootprint(raster, reference), { width: 3, height: 2 });
  assert.deepEqual(imageFootprint(vector, reference), { width: 2.5, height: 2 });
  assert.throws(() => imageReference('img:gate.png{scale=0}'), /greater than zero/);
  assert.throws(() => imageFootprint(raster, { ...reference, scale: 0.02 }), /positive dimensions/);
  assert.throws(() => imageFootprint(vector, { ...reference, scale: 10000 }), error =>
    error instanceof InlineImageError && error.unsupported && /exceeds 8192/.test(error.message));
});
