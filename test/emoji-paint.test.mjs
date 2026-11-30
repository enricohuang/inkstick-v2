import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { emojiReference, getEmoji, render, rendererNames } from '@inkstick/core';
import { paintEmoji } from '../dist/emoji-paint.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const example = JSON.parse(read('examples/emoji-palette.json'));
const colors = svg => [...svg.matchAll(/(?:fill|stroke|stop-color)="#([a-fA-F0-9]{6,8})"/g)].map(match => match[1]);

test('grayscale preserves original opacity and inherited fills on a separate copy', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">' +
    '<g fill="#4488cc80"><path d="M0 0h24v24H0z" opacity=".5"/></g>' +
    '<path d="M24 24h12v12H24z"/></svg>';
  const input = Object.freeze({ kind: 'svg', width: 36, height: 36, svg });
  const gray = paintEmoji(input, emojiReference('#0:smile:'));
  assert.match(gray.svg, /fill="#7b7b7b80"/);
  assert.match(gray.svg, /opacity="\.5"/);
  assert.match(gray.svg, /fill="#000000"/);
  assert.equal(input.svg, svg);
  assert.equal(paintEmoji(input, emojiReference(':smile:')), input);
});

test('the HSLuv package and complete license match the pinned provenance', () => {
  const source = JSON.parse(read('third_party/hsluv/provenance.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.packages['node_modules/hsluv'].integrity, source.integrity);
  for (const [file, expected] of Object.entries(source.files)) {
    assert.equal(createHash('sha256').update(read('node_modules/hsluv/' + file)).digest('hex'), expected);
  }
  assert.deepEqual(read('third_party/hsluv/LICENSE'), read('node_modules/hsluv/LICENSE'));
});

for (const renderer of rendererNames) {
  test(`${renderer} keeps distinct tone variants, original geometry and attribution`, async () => {
    const original = getEmoji('smile').svg;
    const { svg } = await render(example, { renderer });
    const images = new Map([...svg.matchAll(/data-sprite-definition="emoji:1f604:([^"]+)"[^>]*href="data:image\/svg\+xml;base64,([^"]+)"/g)]
      .map(([, variant, content]) => [variant, Buffer.from(content, 'base64').toString('utf8')]));
    assert.deepEqual([...images.keys()].sort(), ['#008080', 'color', 'gray']);
    assert.ok(colors(images.get('gray')).every(value => value.slice(0, 2).repeat(3) === value.slice(0, 6)));
    assert.ok(new Set(colors(images.get('#008080'))).size >= 3);
    assert.notDeepEqual(colors(images.get('#008080')), colors(images.get('color')));
    assert.equal(getEmoji('smile').svg, original);
    assert.match(svg, /data-inkstick-emoji-license="true"/);
  });
}
