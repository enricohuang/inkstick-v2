import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render } from '@inkstick/core';

const draw = (text, wrapWidth, renderer = 'inkstick') => render({
  type: 'class', nodes: [], legend: { text, textFormat: 'creole', style: { text: { wrapWidth } } },
}, { renderer });
const tags = (root, name) => Array.from(root.getElementsByTagName(name));
const grid = view => tags(new DOMParser().parseFromString(view.svg, 'image/svg+xml'), 'g')
  .filter(node => node.getAttribute('data-rich-block') === 'table');
const words = row => tags(row, 'text').map(node => node.textContent);
const stops = row => tags(row, 'line').filter(line => line.getAttribute('x1') === line.getAttribute('x2'))
  .map(line => Number(line.getAttribute('x1')));
const inkX = node => Number(node.getAttribute('transform').match(/^translate\(([^ ]+)/)[1]);

test('Every wrapped table row uses one measured column grid in each renderer', async () => {
  const source = '|Container ready to move|Transfer able to proceed|\n|All seals checked|Cold room assigned|';
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await draw(source, 210, renderer);
    const rows = grid(view);
    assert.deepEqual(rows.map(words), [
      ['Container', 'ready to', 'move', 'Transfer', 'able to', 'proceed'], ['All seals', 'checked', 'Cold room', 'assigned'],
    ]);
    assert.deepEqual(stops(rows[0]), stops(rows[1]));
    assert.deepEqual([view.document.blocks[0].width, view.document.blocks[0].height], [242, 178]);
  }
});

test('Ragged rows retain the clearances for every column', async () => {
  const view = await draw('|Preview|Freight|Slot|\n|Carton|Cold storage|\n|Crate|', 172);
  const rows = grid(view);
  assert.deepEqual(rows.map(words), [['Preview', 'Freight', 'Slot'], ['Carton', 'Cold', 'storage'], ['Crate']]);
  const columns = stops(rows[0]);
  assert.equal(columns.length, 4);
  for (const row of rows) assert.deepEqual(stops(row), columns);
});

test('The preferred width can expand to fit column floors and split a long identifier', async () => {
  const view = await draw('|RefrigerationMonitoringInstrumentation|Status|', 105);
  const rows = grid(view);
  assert.deepEqual(words(rows[0]), ['RefrigerationM', 'onitoringInstru', 'mentation', 'Status']);
  assert.equal(view.document.blocks[0].width, 211);
  assert.ok(stops(rows[0]).at(-1) - stops(rows[0])[0] > 105);
});

test('Fractional widths survive in the grid and round up at the annotation boundary', async () => {
  const view = await draw('|Transit ready|Today afternoon|\n|Truck checked|Weighed pallet|', 174.5);
  const columns = stops(grid(view)[0]);
  assert.equal(columns.at(-1) - columns[0], 174.5);
  assert.deepEqual([view.width, view.document.blocks[0].width], [271, 207]);
});

test('Per-cell justification is applied to each continuation with the common inset', async () => {
  const view = await draw('|<r>Load pallet|<c>Pending storage decision|<l>Review container|\n|<r>ID|<c>Status|<l>Action|', 255);
  const [first, second] = grid(view);
  const active = tags(first, 'text');
  const short = tags(second, 'text');
  assert.deepEqual(words(first), ['Load', 'pallet', 'Pending', 'storage', 'decision', 'Review', 'container']);
  assert.ok(inkX(short[0]) > inkX(active[0]));
  assert.equal(inkX(short[2]), inkX(active[5]));
  assert.equal(inkX(active[5]), inkX(active[6]));
  assert.ok(inkX(short[1]) > stops(second)[1]);
});

test('Fitted columns keep independent row fill, cell fill and border paint', async () => {
  const view = await draw('<#aliceblue,#navy>|Crate arrival schedule|<r>Ready to load|\n|<#yellow>Schedule|Checked|', 192);
  const [first, second] = grid(view);
  assert.deepEqual(tags(first, 'rect').map(node => node.getAttribute('fill')), ['#f0f8ff', '#f0f8ff']);
  assert.deepEqual(tags(second, 'rect').map(node => node.getAttribute('fill')), ['#ffff00']);
  assert.ok([...tags(first, 'line'), ...tags(second, 'line')].every(node => node.getAttribute('stroke') === '#000080'));
});

test('A passive table hyperlink survives each wrapped run', async () => {
  const view = await draw('|[[https://example.org Review cargo tracking]]|On hold|', 154);
  const [row] = grid(view);
  assert.deepEqual(tags(row, 'a').map(anchor => [anchor.getAttribute('href'), tags(anchor, 'text')[0].textContent,
    tags(anchor, 'title')[0].textContent]), [
    ['https://example.org', 'Review cargo', 'https://example.org'],
    ['https://example.org', 'tracking', 'https://example.org'],
  ]);
});

test('The runnable inventory keeps original headings and extends a short row to the shared boundary', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/document-table-wrapping.json', import.meta.url), 'utf8'));
  const view = await render(source);
  const rows = grid(view);
  assert.equal(words(rows[0]).join(' '), 'Container Inspection decision');
  assert.ok(tags(rows[0], 'text').every(node => Number(node.getAttribute('stroke-width')) > 0));
  assert.deepEqual(stops(rows.at(-1)), stops(rows[0]));
});
