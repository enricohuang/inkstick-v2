import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render } from '@inkstick/core';

const model = (text, wrapWidth, style = {}) => ({
  type: 'class', nodes: [], legend: { text, textFormat: 'creole', style: { text: { wrapWidth, ...style } } },
});
const children = (root, name) => Array.from(root.getElementsByTagName(name));
const parts = (view, kind) => children(new DOMParser().parseFromString(view.svg, 'image/svg+xml'), 'g')
  .filter(node => node.getAttribute('data-rich-block') === kind);
const text = row => children(row, 'text').map(node => node.textContent);
const position = node => Number(node.getAttribute('transform').match(/^translate\(([^ ]+)/)[1]);
const firstLetter = row => children(row, 'text').at(-1);

test('Numbered continuation rows keep a hanging indent and one prefix', async () => {
  const view = await render(model('# Review cargo transfer receipt\n# Confirm crate seal', 132));
  const rows = parts(view, 'list');
  assert.deepEqual(rows.map(text), [['1.', 'Review cargo'], ['transfer receipt'], ['2.', 'Confirm crate'], ['seal']]);
  assert.deepEqual(rows.map(row => position(firstLetter(row))), Array(4).fill(position(firstLetter(rows[0]))));
  assert.deepEqual([view.document.blocks[0].width, view.document.blocks[0].height], [160, 136]);
});

test('Each bulleted item owns one mark while its full prose wraps in both renderers', async () => {
  const source = model('* Inspect each Cold Room Panel\n* Sign invoice copy', 128);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    const rows = parts(view, 'list');
    assert.deepEqual(rows.map(row => children(row, 'circle').length), [1, 0, 0, 1, 0]);
    assert.deepEqual(rows.map(text), [['Inspect each'], ['Cold Room'], ['Panel'], ['Sign invoice'], ['copy']]);
  }
});

test('Nested levels reserve an additional indentation before measuring their words', async () => {
  const view = await render(model('* Transfer box to receiving\n** Review quality tag\n*** Copy a seal number', 150));
  const rows = parts(view, 'list');
  const x = rows.map(row => position(firstLetter(row)));
  assert.deepEqual(x.map(value => value - x[0]), [0, 0, 24, 24, 48, 48]);
});

test('A multi-digit prefix obtains space without splitting the number or repeating it', async () => {
  const view = await render(model(Array.from({ length: 11 }, () => '# Check').join('\n'), 94));
  const rows = parts(view, 'list');
  assert.deepEqual(rows.map(row => text(row)[0]), Array.from({ length: 11 }, (_, index) => `${index + 1}.`));
  assert.ok(position(firstLetter(rows[9])) > position(firstLetter(rows[8])));
});

test('A tree keeps branch stubs on authored items and vertical strokes through continuation rows', async () => {
  const view = await render(model('|_ Transfer carton label\n  |_ Inspect storage arrangement\n  |_ Seal', 125));
  const rows = parts(view, 'tree');
  const horizontals = row => children(row, 'line').filter(line => line.getAttribute('y1') === line.getAttribute('y2'));
  assert.deepEqual(rows.map(text), [['Transfer'], ['carton label'], ['Inspect'], ['storage'], ['arrangeme'], ['nt'], ['Seal']]);
  assert.deepEqual(rows.map(row => horizontals(row).length), [1, 0, 1, 0, 0, 0, 1]);
  assert.ok(rows.slice(3, 6).every(row => children(row, 'line').length > 0));
});

test('Wrapped link targets stay attached to prose without consuming another bullet', async () => {
  const view = await render(model('* [[https://example.org Signed transfer receipt]]', 114));
  const rows = parts(view, 'list');
  assert.deepEqual(rows.map(text), [['Signed'], ['transfer'], ['receipt']]);
  assert.deepEqual(rows.flatMap(row => children(row, 'a').map(anchor => anchor.getAttribute('href'))), Array(3).fill('https://example.org'));
  assert.deepEqual(rows.map(row => children(row, 'circle').length), [1, 0, 0]);
});

test('The runnable example includes measured checklist and storage regions', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/document-outline-wrapping.json', import.meta.url), 'utf8'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    assert.ok(parts(view, 'list').length > 2);
    assert.ok(parts(view, 'tree').length > 3);
    assert.equal(parts(view, 'list').flatMap(text).filter(value => /^(1|2)\.$/.test(value)).length, 2);
  }
});
