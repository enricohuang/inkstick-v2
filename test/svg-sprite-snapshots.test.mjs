import assert from 'node:assert/strict';
import test from 'node:test';
import { svgSprite, SvgSpriteError, SvgSpriteSchema, maxSvgSpriteText } from '@inkstick/core';

test('an SVG resource uses viewport extents and preserves text and local paint references', () => {
  const snapshot = svgSprite(`<svg width="60" height="45" viewBox="3 -4 12 11">
    <defs><linearGradient id="tone"/></defs>
    <rect width="10" height="9" fill="url(#tone)"/>
    <text> Dock  2 <tspan> east</tspan></text>
  </svg>`);
  assert.deepEqual([snapshot.kind, snapshot.width, snapshot.height], ['svg', 12, 11]);
  assert.match(snapshot.svg, /fill="url\(#tone\)"/);
  assert.match(snapshot.svg, /<text> Dock  2 <tspan> east<\/tspan><\/text>/);
  assert.deepEqual(SvgSpriteSchema.parse(snapshot), snapshot);
});

test('canonical dimensions can provide a viewport and malformed viewBox data still fails validation', () => {
  const snapshot = { kind: 'svg', width: 48, height: 32, svg: '<svg><rect width="20" height="10"/></svg>' };
  assert.deepEqual(SvgSpriteSchema.parse(snapshot), snapshot);
  assert.equal(SvgSpriteSchema.safeParse({ ...snapshot, svg: '<svg viewBox="0 0 12 0"/>' }).success, false);
  assert.equal(SvgSpriteSchema.safeParse({ ...snapshot, width: 1024, height: 1000 }).success, false);
  const absolute = svgSprite('<svg width="1in" height="2.5cm"/>');
  assert.equal(absolute.width, 96);
  assert.equal(absolute.height, 2.5 * (96 / 2.54));
});

test('static SVG checks report a located XML or external-reference issue', () => {
  const malformed = '<svg viewBox="0 0 4 4">\n<g>\n</svg>';
  assert.throws(() => svgSprite(malformed), error => error instanceof SvgSpriteError &&
    !error.unsupported && error.line === 2 && /Malformed SVG XML/.test(error.message));
  const external = '<svg viewBox="0 0 4 4">\n<path fill="u\\72l(accent.svg#paint)"/>\n</svg>';
  assert.throws(() => svgSprite(external), error => error instanceof SvgSpriteError &&
    error.unsupported && error.line === 2 && error.column === 1 && /paint references/.test(error.message));
  const tooLong = `<svg viewBox="0 0 4 4"><text>${'a'.repeat(maxSvgSpriteText + 1)}</text></svg>`;
  assert.throws(() => svgSprite(tooLong), error => error instanceof SvgSpriteError && error.unsupported && /SVG text exceeds/.test(error.message));
});
