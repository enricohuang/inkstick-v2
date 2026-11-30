import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, parseModel, render, renderPages, SequenceReferenceOptionsSchema } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-reference-appearance.json', import.meta.url), 'utf8'));

test('reference tab and body use separate paints and caption metrics', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(sample, { renderer });
    const [reference] = layout.references;
    assert.equal(reference.headingRows[0].appearance.size, 20);
    assert.equal(reference.captionRows[0].appearance.style.color, 'darkgreen');
    assert.ok(reference.headHeight >= 30);
    assert.match(svg, /data-sequence-reference="true"/);
    assert.match(svg, /https:\/\/example\.org\/parcel-guide/);
    assert.match(svg, /https:\/\/example\.org\/receipt-details/);
  }
});

test('selected page retains styled reference coverage and the authored links', async () => {
  const model = parseModel(sample);
  const pages = await renderPages(model, { metadata: true });
  assert.equal(pages.length, 2);
  assert.deepEqual(pages[0].layout.references, []);
  assert.equal(pages[1].layout.references[0].link.href, 'https://example.org/parcel-guide');
  assert.deepEqual(extractDiagramMetadata(pages[1].svg).model, model);
  assert.deepEqual(model.events.find(event => event.type === 'reference').over, ['Desk', 'Audit']);
});

test('the reference builder shares the canonical strict options', () => {
  const style = SequenceReferenceOptionsSchema.parse({
    style: { background: 'ivory', fill: 'solid' },
    headerStyle: { inherit: false, text: { bold: true } },
    labelTextStyle: { size: 20 },
  });
  assert.equal(SequenceReferenceOptionsSchema.safeParse({ tabStyle: {} }).success, false);
  const model = diagram('sequence').participant('Desk').reference('Desk', 'Parcel review', style).build();
  assert.deepEqual(model.events[0], { type: 'reference', over: ['Desk'], label: 'Parcel review', ...style });
});
