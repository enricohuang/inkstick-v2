import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { create as createFont } from 'fontkit';
import { render, rendererNames, svgToEps } from '@inkstick/core';

const frame = body => `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120">${body}</svg>`;
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const selective = svg => svgToEps(svg, { text: 'selectable' });

test('selectable export describes reusable bundled glyphs in Type 3 subsets', () => {
  const svg = frame('<text x="10" y="25">Desk 42</text>');
  const eps = selective(svg);
  assert.match(eps, /% Inkstick-Text: selectable/);
  assert.match(eps, /\/FontType 3 def/);
  assert.match(eps, /\/BuildGlyph \{.*\/\.notdef.*\} bind def/);
  assert.match(eps, /\/uni0044 \{/);
  assert.match(eps, /setcachedevice/);
  assert.match(eps, /10 25 moveto <01> show/);
  assert.doesNotMatch(svgToEps(svg), /\/FontType 3|\bshow\b/);
  assert.throws(() => svgToEps(svg, { text: 'system' }), /outlines or selectable/);
});

test('the same glyph occupies one slot at different sizes or authored positions', () => {
  const svg = frame('<text x="20" y="34" font-size="18">AAA</text><text x="70" y="80" font-size="22">A</text>');
  const eps = selective(svg);
  assert.equal((eps.match(/\/uni0041 \{/g) ?? []).length, 1);
  assert.equal((eps.match(/<01> show/g) ?? []).length, 4);
  assert.match(eps, /\[18 0 0 -18 0 0\] makefont/);
  assert.match(eps, /\[22 0 0 -22 0 0\] makefont/);
});

test('large character sets split into Type 3 subsets with byte-sized slots', async () => {
  const font = createFont(await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url)));
  const codes = font.characterSet.filter(point => point > 0x20 && point < 0xfff0 && !/\p{Mark}|\p{Separator}/u.test(String.fromCodePoint(point)));
  const characters = escape(String.fromCodePoint(...codes.slice(0, 285)));
  const eps = selective(frame(`<text x="2" y="20" font-family="Inkstick Mono">${characters}</text>`));
  assert.ok((eps.match(/\/FontType 3/g) ?? []).length >= 2);
  assert.equal((eps.match(/<[0-9a-f]{2}> show/g) ?? []).length, 285);
  assert.doesNotMatch(eps, /Encoding 256 \/uni|<[0-9a-f]{3}> show/);
});

test('stroke over and under selectable fills retains authored paint order', () => {
  const text = order => frame(`<text x="20" y="35" font-size="20" fill="red" stroke="black" stroke-width="2" paint-order="${order}">A</text>`);
  const under = selective(text('stroke fill')).split('%%Page:')[1];
  const over = selective(text('fill stroke')).split('%%Page:')[1];
  assert.ok(under.indexOf('setdash stroke') < under.indexOf('> show'));
  assert.ok(over.indexOf('setdash stroke') > over.indexOf('> show'));
});

test('both bundled rendering faces produce deterministic selectable resources', async () => {
  for (const renderer of rendererNames) {
    const image = await render('Clerk -> Desk: Bring the parcel', { renderer, metadata: true });
    const eps = selective(image.svg);
    assert.equal(eps, selective(image.svg));
    assert.match(eps, /\/FontType 3 def/);
    assert.match(eps, /% Inkstick-Metadata-UTF8-Hex:/);
    assert.match(eps, /%%EndProlog\n%%Page: 1 1/);
    assert.match(eps, /inkstickSave restore\nshowpage\n%%Trailer/);
    assert.doesNotMatch(eps, /\/ImageType|NaN|Infinity/);
  }
});
