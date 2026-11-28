import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render } from '@inkstick/core';

const color = { kind: 'conditional-color', light: '#092847', dark: '#fff3b7' };
const source = (text, options = {}) => ({
  type: 'class', nodes: [], pageStyle: { background: options.page ?? 'white' },
  legend: { text, textFormat: 'creole', frameStyle: { background: options.frame ?? 'white' },
    style: { text: { color, ...options.text } } },
});
const descendants = (node, name) => Array.from(node.getElementsByTagName(name));
const cells = view => descendants(new DOMParser().parseFromString(view.svg, 'image/svg+xml'), 'g')
  .filter(node => node.getAttribute('data-rich-block') === 'table');
const paints = view => cells(view).flatMap(row => descendants(row, 'text').map(node => [node.textContent, node.getAttribute('fill')]));
const strokes = view => [...new Set(cells(view).flatMap(row => descendants(row, 'line').map(node => node.getAttribute('stroke'))))];

test('Explicit cell fill selects a different foreground within the same table', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source('|<#black>Night|<#white>Day|'), { renderer });
    assert.deepEqual(paints(view), [['Night', color.dark], ['Day', color.light]]);
    assert.deepEqual(strokes(view), [color.light]);
  }
});

test('Decorative row fills do not change the contrast surface of otherwise unstyled cells', async () => {
  const view = await render(source('<#black>|<#white>Label|Night|', { frame: 'black' }));
  assert.deepEqual(paints(view), [['Label', color.light], ['Night', color.dark]]);
  const light = await render(source('<#black>|Title|Night|'));
  assert.deepEqual(paints(light), [['Title', color.light], ['Night', color.light]]);
  assert.ok(cells(light).every(row => descendants(row, 'rect').some(rect => rect.getAttribute('fill') === '#000000')));
});

test('Cell contrast uses RGB for partial alpha and the light surface for zero alpha', async () => {
  const view = await render(source('|<#00000001>Night|<#00000000>Open|<#ffffff01>Day|Backdrop|', { frame: 'black', page: 'black' }));
  assert.deepEqual(paints(view), [['Night', color.dark], ['Open', color.light], ['Day', color.light], ['Backdrop', color.dark]]);
});

test('A page contrast override affects glyphs while table borders use the frame', async () => {
  const view = await render(source('|<#white>Night|Day|', { page: 'black', text: { contrastBackground: 'page' } }));
  assert.deepEqual(paints(view), [['Night', color.dark], ['Day', color.dark]]);
  assert.deepEqual(strokes(view), [color.light]);
});

test('Inline paint and passive link ink retain their own precedence', async () => {
  const view = await render(source('|<#black><color:green>Accepted</color>|<#black>[[https://example.org Details]]|Day|'));
  assert.deepEqual(paints(view), [['Accepted', '#008000'], ['Details', '#315d91'], ['Day', color.light]]);
  assert.equal(descendants(cells(view)[0], 'a')[0].getAttribute('href'), 'https://example.org');
});

test('Wrapped cells keep their foreground across continuations and preserve explicit border paint', async () => {
  const view = await render(source('<#white,#navy>|<#black>Check crate labels before storage|Record the results|', { text: { wrapWidth: 190 } }));
  assert.deepEqual(paints(view).slice(0, 3), [
    ['Check crate', color.dark], ['labels before', color.dark], ['storage', color.dark],
  ]);
  assert.deepEqual(strokes(view), ['#000080']);
});

test('Literal text foreground controls the default table stroke with the same measured geometry', async () => {
  const input = '|<#black>Night|<#white>Day|';
  const view = await render(source(input, { text: { color: 'maroon' } }));
  const original = await render(source(input));
  assert.deepEqual(paints(view), [['Night', '#800000'], ['Day', '#800000']]);
  assert.deepEqual(strokes(view), ['#800000']);
  assert.deepEqual([view.width, view.height], [original.width, original.height]);
});

test('The runnable table retains light and dark ink and its explicitly authored grid', async () => {
  const input = JSON.parse(await readFile(new URL('../examples/document-table-contrast.json', import.meta.url), 'utf8'));
  const view = await render(input);
  const colors = new Set(paints(view).map(([, ink]) => ink));
  assert.deepEqual(colors, new Set([color.light, color.dark]));
  assert.deepEqual(strokes(view), ['#34566d']);
});
