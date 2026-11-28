import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { TextStyleSchema, render } from '@inkstick/core';

const sheet = { type: 'class', nodes: [] };
const model = (text, wrapWidth, style = {}, textFormat = 'plain', padding) => ({
  ...sheet, legend: { text, textFormat, style: { text: { wrapWidth, ...style }, padding } },
});
const glyphs = (view, role = 'legend') => {
  const svg = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
  const box = Array.from(svg.getElementsByTagName('g')).find(node => node.getAttribute('data-document-block') === role);
  return Array.from(box.getElementsByTagName('text'));
};
const words = (view, role) => glyphs(view, role).map(node => node.textContent);

test('A measured wrapping limit accepts zero and finite fractional values', () => {
  for (const wrapWidth of [0, 0.5, 175]) assert.deepEqual(TextStyleSchema.parse({ wrapWidth }), { wrapWidth });
  for (const wrapWidth of [-1, Infinity, NaN, '175']) assert.equal(TextStyleSchema.safeParse({ wrapWidth }).success, false);
});

test('Plain caption wrapping uses renderer-local bundled metrics', async () => {
  const source = model('Each sample has a storage drawer', 108);
  const paper = await render(source);
  const sketch = await render(source, { renderer: 'excalidraw' });
  assert.deepEqual(words(paper), ['Each sample', 'has a storage', 'drawer']);
  assert.deepEqual(words(sketch), ['Each sample', 'has a', 'storage', 'drawer']);
  assert.equal(sketch.document.blocks[0].height - paper.document.blocks[0].height, 26);
});

test('Explicit zero keeps authored rows, spaces, and Creole emphasis', async () => {
  const plain = await render(model('Sample   drawer\nStorage', 0));
  const rich = await render(model('**Each   sample**\nCooled <i>drawer</i>', 0, {}, 'creole'));
  assert.deepEqual(words(plain), ['Sample   drawer', 'Storage']);
  assert.deepEqual(words(rich), ['Each   sample', 'Cooled ', 'drawer']);
  assert.ok(Number(glyphs(rich)[0].getAttribute('stroke-width')) > 0);
});

test('Overlong tokens break only at complete graphemes and keep oversized individual glyphs', async () => {
  const measured = await render(model('CaféCaféCafé', 53));
  const tight = await render(model('cold', 0.5));
  assert.deepEqual(words(measured), ['CaféC', 'aféCa', 'fé']);
  assert.deepEqual(words(tight), ['c', 'o', 'l', 'd']);
});

test('Explicit monospaced typography measures the exact face it paints', async () => {
  const source = model('Inbound carton depot', 118, { font: 'mono', size: 20 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    assert.deepEqual(words(view), ['Inbound', 'carton', 'depot']);
    assert.ok(glyphs(view).every(node => node.getAttribute('font-family') === 'Inkstick Mono'));
  }
});

test('Wrapped inline sizes and hyperlinks survive onto each measured row', async () => {
  const caption = 'Crate <size:28>transfer record</size>';
  const sized = await render(model(caption, 110, {}, 'creole'));
  const styled = await render(model(caption, 110, { color: 'blue' }, 'creole'));
  assert.deepEqual(sized.document.blocks[0].rowHeights, [41, 41, 41]);
  assert.deepEqual(styled.document.blocks[0].rowHeights, [26, 41, 41]);
  const sketch = await render(model(caption, 110, {}, 'creole'), { renderer: 'excalidraw' });
  assert.deepEqual(sketch.document.blocks[0].rowHeights, [41, 41, 41]);
  assert.deepEqual(glyphs(sized).map(node => [node.textContent, node.getAttribute('font-size')]), [
    ['Crate', '16'], ['transfer', '28'], ['record', '28'],
  ]);
  const linked = await render(model('[[https://example.org Incoming warehouse records]]', 108, {}, 'creole'));
  assert.deepEqual(words(linked), ['Incoming', 'warehouse', 'records']);
  assert.ok(glyphs(linked).every(node => node.parentNode.getAttribute('href') === 'https://example.org'));
});

test('The wrapping example measures each annotation before adding its padding', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/document-wrapping.json', import.meta.url), 'utf8'));
  const view = await render(source);
  const legend = view.document.blocks.find(box => box.role === 'legend');
  assert.ok(legend.lines.length >= 3);
  assert.ok(legend.width <= source.legend.style.text.wrapWidth + 2 * source.legend.style.padding);
  assert.ok(words(view).join(' ').includes('handoff form'));
});

test('A title with a wrapping limit sizes the sheet from the measured rows and body', async () => {
  const source = { type: 'class', nodes: [{ id: 'Crate', kind: 'class' }],
    title: 'Crates transferred across the chilled sample loading area', titleStyle: { text: { wrapWidth: 115 } } };
  const view = await render(source);
  const title = view.document.blocks.find(box => box.role === 'title');
  assert.ok(words(view, 'title').length > 2);
  assert.equal(view.document.width, Math.max(view.document.body.width, title.width + 64));
});
