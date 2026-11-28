import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { create as createFont } from 'fontkit';
import { renderImageMap, renderMappedPng, rendererNames, svgToImageMap, svgToPng } from '@inkstick/core';

const frame = (body, width = 320, height = 180, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ${extra}>${body}</svg>`;
const coords = (body, options) => svgToImageMap(frame(body), options).areas[0]?.coords;

test('image map rectangles use the same viewport rounding as PNG', () => {
  const source = frame('<a href="#bay"><rect x="7.5" y="4.5" width="300" height="200"/></a>', 85, 67);
  const map = svgToImageMap(source, { scale: 1.25 });
  const bytes = svgToPng(source, { scale: 1.25 });
  assert.deepEqual([map.width, map.height], [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]);
  assert.deepEqual(map.areas[0].coords, [9, 5, 106, 84]);
  assert.throws(() => svgToImageMap(source, { scale: 0.001 }), /zero-size/);
});

test('nested viewports, affine transforms and visible strokes share pixel coordinates', () => {
  const body = '<g transform="translate(17 9)"><a href="#map" transform="rotate(90)">' +
    '<rect x="10" y="-15" width="20" height="8" stroke="black" stroke-width="2"/></a></g>';
  const [left, top, right, bottom] = coords(body);
  // Right angles can add a pixel after outward rounding a floating point bound.
  assert.deepEqual([left, top, right, bottom].map((value, index) => Math.abs(value - [23, 18, 33, 40][index]) < 2), [true, true, true, true]);
  const source = frame('<svg width="40" height="40" x="11" y="24" viewBox="5 5 20 20">' +
    '<a href="#locker"><rect x="3" y="4" width="25" height="26"/></a></svg>', 200, 100, 'viewBox="0 0 100 100"');
  assert.deepEqual(svgToImageMap(source).areas[0].coords, [61, 24, 101, 64]);
});

test('curved path bounds use the extrema of the painted outline', () => {
  const curve = '<a href="#curve"><path d="M10 100 C10 0 110 0 110 100"/></a>';
  assert.deepEqual(coords(curve), [10, 25, 110, 100]);
  const rounded = '<a href="#arc"><path d="M10 50.25 A40 20 0 0 1 90 50.25 L90 70 H10z"/></a>';
  assert.deepEqual(coords(rounded), [10, 30, 90, 70]);
});

test('local symbol use and object-relative clips are composed in the right order', () => {
  const clip = '<clipPath id="cell" clipPathUnits="objectBoundingBox"><rect x=".25" y=".25" width=".5" height=".5"/></clipPath>';
  const symbol = '<symbol id="shape" viewBox="0 0 20 10"><rect width="20" height="10" clip-path="url(#cell)"/></symbol>';
  const body = `<defs>${clip}${symbol}</defs><a href="#clip"><use href="#shape" x="30" y="41" width="60" height="30"/></a>`;
  assert.deepEqual(coords(body), [45, 48, 75, 64]);
});

test('clickable text uses bundled glyph advances and the selected baseline', async () => {
  const font = createFont(await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url)));
  const label = 'Bay  7';
  const scale = 20 / font.unitsPerEm;
  const width = font.layout(label).positions.reduce((sum, glyph) => sum + glyph.xAdvance, 0) * scale;
  const row = `<a href="#text"><text x="100" y="55" font-family="Inkstick Mono" font-size="20" text-anchor="middle">${label}</text></a>`;
  assert.deepEqual(coords(row), [Math.floor(100 - width / 2), Math.floor(55 - font.ascent * scale),
    Math.ceil(100 + width / 2), Math.ceil(55 - font.descent * scale)]);
});

test('first-hit ordering keeps caption links ahead of owners and escapes HTML attributes', () => {
  const body = '<g data-hyperlink="element"><a href="guide?a=1&amp;b=2" data-hyperlink-origin="owner">' +
    '<title>Pick &quot;up&quot;</title><rect width="120" height="80" data-link-hit-area="true"/>' +
    '<a href="#bay"><text x="20" y="40">Bay map</text></a></a></g>' +
    '<a><title>Passive</title><rect x="200" y="10" width="50" height="20"/></a>';
  const result = svgToImageMap(frame(body), { name: 'pickup-map', target: '_self' });
  assert.ok(result.areas.findIndex(area => area.href === '#bay') < result.areas.findIndex(area => area.href?.includes('guide')));
  assert.match(result.map, /href="guide\?a=1&amp;b=2"/);
  assert.match(result.map, /title="Pick &quot;up&quot;"/);
  assert.doesNotMatch(result.map, /href=""/);
  assert.equal(result.areas.find(area => area.title === 'Passive').alt, undefined);
  assert.equal(svgToImageMap(frame('<rect width="10" height="10"/>')).map, '');
});

test('image maps reject nonlocal references, cycles and active values', () => {
  for (const [body, error] of [
    ['<a href="javascript:alert(0)"><rect width="10" height="15"/></a>', /passive URLs/],
    ['<image href="https://example.org/art.png"/>', /must be embedded/],
    ['<defs><g id="a"><use href="#a"/></g></defs><use href="#a"/>', /cyclic local reference/],
    ['<style>path {fill:none}</style>', /explicit measured attributes/],
    ['<a href="#x" onload="run()"/>', /event handlers/],
  ]) assert.throws(() => svgToImageMap(frame(body)), error);
  assert.throws(() => svgToImageMap('<!DOCTYPE svg>' + frame('')), /document types/);
});

test('the runnable example produces bounded anchors and passive tips for both renderers', async () => {
  const source = await readFile(new URL('../examples/sequence-pickup-map.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const result = await renderMappedPng(source, { renderer });
    const { areas } = await renderImageMap(source, { renderer });
    assert.deepEqual(result.areas, areas);
    assert.deepEqual(areas.filter(area => area.href).map(area => area.alt), ['Open pickup guide']);
    assert.equal(areas.find(area => area.title === 'Ready for the courier').href, undefined);
    for (const { coords: [left, top, right, bottom] } of areas)
      assert.ok(0 <= left && left < right && right <= result.width && 0 <= top && top < bottom && bottom <= result.height);
    assert.deepEqual(result.png, svgToPng(result.svg));
  }
});
