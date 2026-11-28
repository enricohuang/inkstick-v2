import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { FrameStyleSchema, StyleSchema, render } from '@inkstick/core';

const sheet = { type: 'class', nodes: [] };
const spacing = { top: 4, right: 13, bottom: 7, left: 2 };
const block = (view, role) => view.document.blocks.find(box => box.role === role);
const anchor = (view, value = 'Review') => {
  const root = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
  return Number(Array.from(root.getElementsByTagName('text')).find(node => node.textContent === value)?.getAttribute('x'));
};

test('Block spacing belongs to the annotation style and validates exact insets', () => {
  const style = { padding: spacing, margin: 0 };
  assert.deepEqual(StyleSchema.parse(style), style);
  assert.equal(FrameStyleSchema.safeParse(style).success, false);
  for (const padding of [-1, { top: 0, right: 1, bottom: 2 }, { ...spacing, left: -1 }]) {
    assert.equal(StyleSchema.safeParse({ padding }).success, false);
  }
});

test('Explicit zero replaces the sixteen-pixel legend padding in both renderers', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const original = await render({ ...sheet, legend: { text: 'Review' } }, { renderer });
    const changed = await render({ ...sheet, legend: { text: 'Review', style: { padding: 0 } } }, { renderer });
    const normal = block(original, 'legend');
    const compact = block(changed, 'legend');
    assert.equal(compact.framed, true);
    assert.equal(normal.width - compact.width, 32);
    assert.equal(normal.height - compact.height, 32);
    assert.equal(anchor(changed), compact.x);
  }
});

test('Asymmetric padding places every text alignment inside the same measured box', async () => {
  for (const textAlignment of ['left', 'center', 'right']) {
    const view = await render({ ...sheet, legend: { text: 'Review', textAlignment, style: { padding: spacing } } });
    const box = block(view, 'legend');
    const { x, width } = box;
    assert.deepEqual(box.paddingInsets, spacing);
    assert.deepEqual([width, box.height], [61, 37]);
    assert.equal(anchor(view), { left: x + 2, center: x + 25, right: x + width - 13 }[textAlignment]);
  }
});

test('Independent margins surround the frame and combine with the sheet inset', async () => {
  const source = { ...sheet, caption: { text: 'Review', alignment: 'center', style: { margin: spacing } } };
  const snug = await render(source);
  const inset = await render({ ...source, pageStyle: { margin: 5 } });
  const inner = block(snug, 'caption');
  const outer = block(inset, 'caption');
  assert.deepEqual([inner.x, inner.y, inner.width, inner.height], [34, 52, 46, 26]);
  assert.deepEqual([outer.x - inner.x, outer.y - inner.y, inset.width - snug.width, inset.height - snug.height], [5, 5, 10, 10]);
  assert.deepEqual(outer.marginInsets, spacing);
});

test('Fractional padding and margin survive while sheet dimensions round up once', async () => {
  const fraction = { top: 0.25, right: 1.5, bottom: 2.5, left: 0.75 };
  const view = await render({ ...sheet, title: 'Review', titleStyle: { padding: fraction, margin: fraction } });
  const box = block(view, 'title');
  assert.deepEqual([box.x, box.y, box.width, box.height, view.width, view.height], [33.125, 32.25, 82, 43.75, 149, 127]);
  assert.equal(anchor(view), 73.75);
  assert.equal(box.framed, false);
});

test('Top legend reserves its margin before the drawing and keeps family geometry', async () => {
  const source = { type: 'class', nodes: [{ id: 'Sample', kind: 'class' }], legend: { text: 'Review', position: 'top' } };
  const reference = await render(source);
  const spaced = await render({ ...source, legend: { ...source.legend, style: { margin: spacing } } });
  assert.deepEqual(spaced.layout, reference.layout);
  assert.equal(spaced.document.body.y - reference.document.body.y, spacing.top + spacing.bottom);
  assert.equal(block(spaced, 'legend').y - block(reference, 'legend').y, spacing.top);
});

test('The example reserves the authored right clearance even when the drawing is wider', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/document-spacing.json', import.meta.url), 'utf8'));
  const view = await render(source);
  const legend = block(view, 'legend');
  assert.equal(legend.x + legend.width, view.width - 32 - 10 - 8);
  assert.equal(anchor(view, 'Each sample is assigned to'), legend.x + 12);
});
