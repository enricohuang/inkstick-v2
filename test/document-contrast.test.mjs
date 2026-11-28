import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { ConditionalTextColorSchema, TextColorSchema, TextStyleSchema, parseModel, render, renderText } from '@inkstick/core';

const base = { type: 'class', nodes: [{ id: 'Manifest', kind: 'class' }] };
const color = { kind: 'conditional-color', light: '#092847', dark: '#fff3b7' };
const gradient = { kind: 'linear-gradient', from: 'white', to: 'white', direction: 'horizontal' };
const model = (pageStyle, frameStyle, text = {}) => ({
  ...base, pageStyle, legend: { text: 'Review', frameStyle, style: { text: { color, ...text } } },
});
const colorOf = (view, value = 'Review') => {
  const svg = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
  return Array.from(svg.getElementsByTagName('text')).find(node => node.textContent === value)?.getAttribute('fill');
};

test('Conditional branches are strictly literal colors in the canonical style', () => {
  assert.deepEqual(ConditionalTextColorSchema.parse(color), color);
  assert.equal(TextColorSchema.parse('white'), 'white');
  assert.deepEqual(TextStyleSchema.parse({ color, contrastBackground: 'page' }), { color, contrastBackground: 'page' });
  for (const invalid of [{ ...color, dark: gradient }, { ...color, light: color }, { ...color, typo: 'black' }]) {
    assert.equal(TextColorSchema.safeParse(invalid).success, false);
  }
  assert.equal(TextStyleSchema.safeParse({ color, contrastBackground: 'shape' }).success, false);
});

test('A frame is the default contrast surface and explicit page contrast keeps its own paint', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const source = model({ background: 'black' }, { background: 'white' });
    const local = await render(source, { renderer });
    const page = await render(model({ background: 'black' }, { background: 'white' }, { contrastBackground: 'page' }), { renderer });
    assert.equal(colorOf(local), color.light);
    assert.equal(colorOf(page), color.dark);
    assert.deepEqual(local.layout, page.layout);
    assert.deepEqual([local.width, local.height], [page.width, page.height]);
    assert.deepEqual(parseModel(source).legend.style.text.color, color);
  }
});

test('Transparent frame paint replaces legacy paint and inherits the resolved page', async () => {
  const source = model(undefined, { background: '#ffffff00' });
  source.legend.style.background = 'white';
  source.styleRules = [
    { selector: { target: 'page', diagram: 'sequence' }, style: { background: 'white' } },
    { selector: { target: 'page', diagram: 'class' }, style: { background: 'black' } },
  ];
  assert.equal(colorOf(await render(source)), color.dark);
  assert.equal(colorOf(await render(model(undefined, { background: 'transparent' }))), color.light);
});

test('Partial alpha compares to white at the brightness threshold and both white stops remain a gradient', async () => {
  for (const [background, expected] of [
    ['#0000007f', color.light], ['#00000080', color.dark], [gradient, color.dark],
  ]) assert.equal(colorOf(await render(model({ background: 'white' }, { background }))), expected);
});

test('Contrast uses the associated background even when its fill is disabled', async () => {
  const page = { background: 'black' };
  assert.equal(colorOf(await render(model(page, { background: 'white', fill: 'none' }))), color.light);
  assert.equal(colorOf(await render(model(page, { color: 'blue', fill: 'hachure' }))), color.dark);
});

test('Explicit inline paint and passive links keep their own lettering colors', async () => {
  const source = model({ background: 'black' });
  source.textFormat = 'creole';
  source.legend.text = 'Review <color:green>Accepted</color> [[https://example.org Details]]';
  const view = await render(source);
  assert.equal(colorOf(view, 'Review '), color.dark);
  assert.equal(colorOf(view, 'Accepted'), '#008000');
  assert.equal(colorOf(view, 'Details'), '#315d91');
});

test('The runnable example picks both inks and retains the same terminal text', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/document-contrast.json', import.meta.url), 'utf8'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    assert.equal(colorOf(view, 'Dispatch record'), color.light);
    assert.equal(colorOf(view, 'Each crate has one dispatch record.'), color.dark);
  }
  const terminal = await renderText(source);
  assert.match(terminal.text, /Each crate has one dispatch record\./);
});
