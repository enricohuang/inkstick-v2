import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  diagram, getRenderingBackend, parseDiagram, parseRichText, render, rendererNames,
} from '@inkstick/core';

const example = JSON.parse(readFileSync(new URL('../examples/bitmap-sprite-captions.json', import.meta.url), 'utf8'));

test('the standard builder and JSON parser retain the same bitmap catalog', () => {
  const graph = diagram('class', { textFormat: 'creole', sprites: example.sprites })
    .class('Parcel', 'Packed <$seal>').toJSON();
  assert.deepEqual(graph.sprites, parseDiagram(example).sprites);
  assert.deepEqual(graph, parseDiagram(graph));
});

test('line wrapping retains a single atomic sprite and its measured width', () => {
  const { text } = getRenderingBackend('inkstick', 'creole', example.sprites);
  assert.equal(text.measure('<$seal*3>', 13), 21);
  const rows = text.authoredLines('Ready <$seal*3> Packed', 16, 13);
  const glyphs = rows.flatMap(row => parseRichText(row).runs.filter(run => run.sprite));
  assert.equal(glyphs.length, 1);
  assert.equal(glyphs[0].sprite.scale, 3);
  assert.ok(rows.some(row => text.measure(row, 13) === 21));
});

for (const renderer of rendererNames) {
  test(renderer + ' shares a bitmap definition across scales and puts its link on the visible glyph', async () => {
    const { svg } = await render(example, { renderer, metadata: false });
    assert.equal(Array.from(svg.matchAll(/data-sprite-definition="seal"/g)).length, 1);
    assert.equal(Array.from(svg.matchAll(/<use\b[^>]+data-sprite="seal"/g)).length, 2);
    assert.match(svg, /fill="#008080" fill-opacity="1" data-sprite-level="7"/);
    assert.match(svg, /<a\b[^>]+href="https:\/\/example\.org\/loading"[^>]*><title>Loading guide<\/title><use\b[^>]+data-sprite="seal"/);
  });
}
