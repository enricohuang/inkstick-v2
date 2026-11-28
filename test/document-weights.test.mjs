import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, TextStyleSchema } from '@inkstick/core';

const sheet = { type: 'class', nodes: [] };
const model = (text, style, textFormat = 'plain', rules) => ({
  ...sheet, legend: { text, textFormat, style: { text: style } },
  ...(rules && { styleRules: [{ selector: { target: 'legend' }, style: { text: rules } }] }),
});
const glyphs = view => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('text'));
const width = node => Number(Number(node.getAttribute('stroke-width')).toFixed(9));
const strokes = view => glyphs(view).map(node => [node.textContent, width(node)]);

test('Canonical weight rejects fractional, out-of-range and string values', () => {
  for (const weight of [100, 500, 900]) assert.deepEqual(TextStyleSchema.parse({ weight }), { weight });
  for (const weight of [99, 901, 400.5, '500']) assert.equal(TextStyleSchema.safeParse({ weight }).success, false);
});

test('Heavier bundled text reserves the synthetic stroke in the same backend that paints it', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const ordinary = await render(model('Review', { weight: 400, size: 18 }), { renderer });
    const heavy = await render(model('Review', { weight: 900, size: 18 }), { renderer });
    assert.deepEqual(strokes(ordinary), [['Review', 0]]);
    assert.deepEqual(strokes(heavy), [['Review', 1.35]]);
    assert.ok(heavy.document.blocks[0].width > ordinary.document.blocks[0].width);
  }
});

test('An explicit shortcut wins over a numeric weight in the same declaration', async () => {
  const bold = await render(model('Review', { bold: true, weight: 900, size: 18 }));
  const plain = await render(model('Review', { bold: false, weight: 900, size: 18 }));
  assert.deepEqual(strokes(bold), [['Review', 0.81]]);
  assert.deepEqual(strokes(plain), [['Review', 0]]);
});

test('Inline emphasis and plain resets replace an inherited weight locally', async () => {
  const strong = await render(model('Ordinary **Strong** row', { weight: 500 }, 'creole'));
  const reset = await render(model('Ordinary <plain>Reset</plain> row', { weight: 900 }, 'creole'));
  assert.deepEqual(strokes(strong), [['Ordinary ', 0.24], ['Strong', 0.72], [' row', 0.24]]);
  assert.deepEqual(strokes(reset), [['Ordinary ', 1.2], ['Reset', 0], [' row', 1.2]]);
});

test('A rule shortcut or weight can be replaced without changing other typography fields', async () => {
  const numeric = await render(model('Review', { weight: 500 }, 'plain', { bold: true, size: 23 }));
  const plain = await render(model('Review', { bold: false }, 'plain', { weight: 900, size: 23 }));
  assert.deepEqual(strokes(numeric), [['Review', 0.345]]);
  assert.deepEqual(strokes(plain), [['Review', 0]]);
  assert.equal(glyphs(numeric)[0].getAttribute('font-size'), '23');
  assert.equal(glyphs(plain)[0].getAttribute('font-size'), '23');
});

test('The wrap limit includes measured weight in every fitted row', async () => {
  const input = model('Receipt transfer record', { weight: 800, size: 18, wrapWidth: 123 });
  const regular = await render(input);
  const draft = await render(input, { renderer: 'excalidraw' });
  assert.deepEqual(strokes(regular), [['Receipt transfer', 1.08], ['record', 1.08]]);
  assert.deepEqual(strokes(draft), [['Receipt', 1.08], ['transfer', 1.08], ['record', 1.08]]);
});

test('A mono face keeps the same weighting and measurement in both styles', async () => {
  const input = model('Cargo logs', { font: 'mono', weight: 650 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(input, { renderer });
    assert.deepEqual(strokes(view), [['Cargo logs', 0.6]]);
    assert.equal(glyphs(view)[0].getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(view.document.blocks[0].width, 129);
  }
});

test('The runnable example shows numeric weight and a stronger inline seal', async () => {
  const input = JSON.parse(await readFile(new URL('../examples/document-weights.json', import.meta.url), 'utf8'));
  const view = await render(input);
  assert.ok(strokes(view).some(([caption, stroke]) => caption === 'Crate verification' && stroke === 2.1));
  assert.ok(strokes(view).some(([caption, stroke]) => caption === 'inspection seal' && stroke === 0.63));
});
