import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render } from '@inkstick/core';

const model = (caption, wrapWidth, extra = {}) => ({
  type: 'class', nodes: [], legend: { text: caption, textFormat: 'creole', style: { text: { wrapWidth, ...extra } } },
});
const glyphs = (view, role = 'legend') => {
  const root = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
  const box = Array.from(root.getElementsByTagName('g')).find(node => node.getAttribute('data-document-block') === role);
  return Array.from(box.getElementsByTagName('text'));
};
const captions = (view, role) => glyphs(view, role).map(node => node.textContent);

test('A heading wraps each measured continuation in its own level and emphasis', async () => {
  const source = model('= Storage room transfer records', 105);
  for (const [renderer, width] of [['inkstick', 99], ['excalidraw', 114]]) {
    const view = await render(source, { renderer });
    const box = view.document.blocks[0];
    assert.deepEqual(captions(view), ['Storage', 'room', 'transfer', 'records']);
    assert.deepEqual([box.width, box.height], [width, 148]);
    for (const node of glyphs(view)) {
      assert.equal(node.getAttribute('font-size'), '20');
      assert.equal(node.parentNode.getAttribute('data-rich-block'), 'heading');
      assert.ok(Number(node.getAttribute('stroke-width')) > 0);
    }
  }
});

test('A heading and plain paragraph wrap separately in the same measured block', async () => {
  const view = await render(model('= Receiving\nEach sample has a storage drawer', 108));
  assert.deepEqual(glyphs(view).map(node => [node.textContent, node.getAttribute('font-size')]), [
    ['Receiving', '20'], ['Each sample', '16'], ['has a storage', '16'], ['drawer', '16'],
  ]);
  assert.deepEqual([view.document.blocks[0].width, view.document.blocks[0].height], [124, 139]);
});

test('A wrapped heading preserves intact combining graphemes', async () => {
  const view = await render(model('= CaféCaféCaféCafé', 65));
  assert.deepEqual(captions(view), ['Café', 'Café', 'Café', 'Café']);
});

test('The explicit zero preserves a long heading and the following authored row', async () => {
  const view = await render(model('= Refrigeration monitor\nChecking values', 0));
  assert.deepEqual(captions(view), ['Refrigeration monitor', 'Checking values']);
  assert.deepEqual([view.document.blocks[0].width, view.document.blocks[0].height], [212, 87]);
});

test('Default ink, inline color, and passive link targets survive structured continuations', async () => {
  const view = await render(model('= <color:green>Inspected delivery record</color>\n[[https://example.org Open transfer list]]', 105, { color: 'maroon' }));
  const ink = glyphs(view);
  assert.deepEqual(ink.slice(0, 3).map(node => [node.textContent, node.getAttribute('fill')]), [
    ['Inspected', '#008000'], ['delivery', '#008000'], ['record', '#008000'],
  ]);
  assert.ok(ink.slice(3).length > 1);
  for (const node of ink.slice(3)) {
    assert.equal(node.parentNode.getAttribute('href'), 'https://example.org');
    assert.equal(node.getAttribute('fill'), '#315d91');
  }
});

test('The runnable wrapping example shows both a structured heading and its prose', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/document-wrapping.json', import.meta.url), 'utf8'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    const text = captions(view, 'caption').join(' ');
    assert.equal(text, 'Receiving checklist Record the new storage slot on the handoff form.');
    assert.ok(view.document.blocks.find(box => box.role === 'caption').width <= 160);
  }
});
