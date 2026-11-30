import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, parseModel, render, renderPages } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/document-mainframe-appearance.json', import.meta.url), 'utf8'));
const { label, ...appearance } = sample.mainframe;

test('shared mainframes honor body, tab and caption appearances through each builder', async () => {
  const models = [
    diagram('class').class('Receipt').mainframe(label, appearance).build(),
    diagram('sequence').participant('Desk').message('Desk', 'Desk', 'Review delivery').mainframe(label, appearance).build(),
    diagram('timing', { duration: 10 }).track('Latch', 'Parcel latch', ['Closed', 'Open'], 'Closed')
      .change('Latch', 5, 'Open').mainframe(label, appearance).build(),
  ];
  for (const model of models) {
    assert.deepEqual(model.mainframe, sample.mainframe);
    for (const renderer of ['inkstick', 'excalidraw']) {
      const { svg, layout, document } = await render(model, { renderer, metadata: true });
      const frame = model.type === 'sequence' ? layout.mainframe : document.mainframe;
      assert.equal(frame.rows[0].appearance.size, 22);
      assert.equal(frame.rows[0].appearance.style.color, 'purple');
      assert.equal(frame.rows[0].appearance.style.font, 'mono');
      assert.match(svg, /data-shadow-distance="8"/);
      assert.deepEqual(extractDiagramMetadata(svg).model, model);
    }
  }
});

test('the document bounds contain a large mainframe shadow and retain outside caption order', async () => {
  const model = { ...sample, mainframe: { ...sample.mainframe, style: { ...sample.mainframe.style, shadow: 1000 } } };
  const { document, svg } = await render(model);
  const frame = document.mainframe;
  const distance = Math.min(frame.width, frame.height) / 2;
  assert.ok(document.width >= frame.x + frame.width + distance);
  assert.ok(document.height >= frame.y + frame.height + distance);
  assert.ok(document.blocks.find(block => block.role === 'caption').y > frame.y + frame.height);
  assert.match(svg, /data-shadow="true"/);
});

test('logical Sequence pages keep their styled mainframe and strict options', async () => {
  const builder = diagram('sequence').participant('Desk').mainframe(label, appearance)
    .message('Desk', 'Desk', 'Review delivery').pageBreak('File the receipt')
    .message('Desk', 'Desk', 'Save receipt');
  const pages = await renderPages(builder.build());
  assert.equal(pages.length, 2);
  assert.ok(pages.every(page => page.layout.mainframe.rows[0].appearance.size === 22));
  assert.throws(() => parseModel({ ...sample, mainframe: { ...sample.mainframe, x: 10 } }),
    error => error.diagnostics.some(row => row.path === 'mainframe'));
});
