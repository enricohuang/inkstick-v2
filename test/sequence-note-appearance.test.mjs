import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyStyleRules, diagram, parseModel, render, renderPages, rendererNames } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-note-appearance.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) test(renderer + ' applies shape, class and inline Sequence note styles', async () => {
  const model = parseModel(sample);
  const projected = applyStyleRules(model);
  const receipt = projected.events[1];
  assert.deepEqual(receipt.over, ['Locker']);
  assert.deepEqual(receipt.style.text, { color: '#144850', font: 'mono', size: 22, alignment: 'left' });
  assert.equal(receipt.style.width, 2);
  assert.equal(receipt.style.background, '#cfeae7');
  const pages = await renderPages(model, { renderer });
  assert.equal(pages.length, 2);
  const first = pages[0].layout.rows.find(row => row.event.type === 'note');
  assert.equal(first.captions[0].appearance.size, 22);
  assert.ok(first.bounds.width >= first.captions[0].width + 36 - 1e-8);
  assert.match(pages[0].svg, /fill="#cfeae7"/);
  assert.match(pages[0].svg, /fill="#144850"[^>]*>Receipt ready<\/text>/);
  assert.match(pages[0].svg, /data-shadow-distance="3"/);
  assert.doesNotMatch(pages[0].svg, />receipt<\/text>/);
  assert.match(pages[1].svg, /fill="#f7fafc"/);
  assert.match(pages[1].svg, /stroke="#3b5d88"/);
  assert.equal(model.events[1].style.text.font, undefined);
});

test('Sequence builders accept the same note options and retain them in nested events', () => {
  const builder = diagram('sequence').participant('Desk').participant('Locker');
  const options = { shape: 'rectangle', styleClasses: ['confirmation'], style: { text: { font: 'mono' } } };
  const model = builder.group('Receipt', body => body.note('Locker', 'Ready', options)).build();
  const note = model.events[0].events[0];
  assert.deepEqual(note, { type: 'note', over: ['Locker'], label: 'Ready', ...options });
});

test('shape-selective rules also style graph notes without changing the node kind', async () => {
  const classModel = {
    type: 'class', nodes: [{ id: 'Receipt', kind: 'note', noteShape: 'hexagon' }], edges: [],
    styleRules: [{ selector: { target: 'note', noteShape: 'hexagon' }, style: { background: '#abcde0' } }],
  };
  const { layout, svg } = await render(classModel);
  assert.equal(layout.nodes[0].node.kind, 'note');
  assert.match(svg, /fill="#abcde0"/);
});
