import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  diagram, extractDiagramMetadata, render, renderImageMap, renderPage, renderPdf, renderText, rendererNames,
  SequenceNoteOptionsSchema, svgToImageMap,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-side-notes.json', import.meta.url), 'utf8'));
const base = 'https://example.org/dispatch/';
const order = base + 'order', intake = base + 'intake', collection = base + 'collection';
const build = () => diagram('sequence').participant('A').participant('B').participant('C');
const rows = result => result.layout.rows.filter(row => row.event.type === 'note');
const axes = result => result.layout.lifelines.map(line => line.x);
const side = (over, position, label = 'Receipt') => build().note(over, label, { position, link: { href: 'guide' } });

for (const renderer of rendererNames) {
  test(`${renderer} extends the left margin for a measured note beside the first Lifeline`, async () => {
    const result = await renderImageMap(side('A', 'left'), { renderer });
    assert.equal(result.width, 722);
    assert.deepEqual(axes(result), [205, 399, 593]);
    assert.deepEqual(rows(result)[0].bounds, { x: 85, width: 100, height: 50 });
    assert.deepEqual(result.areas[0].coords, [85, 150, 185, 200]);
  });

  test(`${renderer} extends the right margin without shifting the Lifeline axes`, async () => {
    const result = await renderImageMap(side('C', 'right'), { renderer });
    assert.equal(result.width, 722);
    assert.deepEqual(axes(result), [129, 323, 517]);
    assert.deepEqual(rows(result)[0].bounds, { x: 537, width: 100, height: 50 });
    assert.deepEqual(result.areas[0].coords, [537, 150, 637, 200]);
  });

  test(`${renderer} extends only the gap immediately left of an interior note owner`, async () => {
    const result = await render(side('B', 'left'), { renderer });
    assert.deepEqual(axes(result), [129, 334, 528]);
    assert.equal(result.width, 657);
    assert.equal(rows(result)[0].bounds.x, 214);
  });

  test(`${renderer} extends only the gap immediately right of an interior note owner`, async () => {
    const result = await render(side('B', 'right'), { renderer });
    assert.deepEqual(axes(result), [129, 323, 528]);
    assert.equal(result.width, 657);
    assert.equal(rows(result)[0].bounds.x, 343);
  });

  test(`${renderer} places a multi-participant side note by the extreme axis on its requested side`, async () => {
    const over = ['C', 'A', 'B'];
    const built = side(over, 'left').note(over, 'Confirmed', { position: 'right' });
    const result = await render(built, { renderer });
    const [left, right] = rows(result);
    const [first, , last] = axes(result);
    assert.deepEqual(left.event.over, over);
    assert.deepEqual(right.event.over, over);
    assert.equal(first - left.bounds.x - left.bounds.width, 20);
    assert.equal(right.bounds.x - last, 20);
    assert.deepEqual(right.lines, ['Confirmed']);
  });

  test(`${renderer} wraps a long side caption before reserving the adjacent width`, async () => {
    const label = 'Review all labels and records before opening the incoming parcel and storing the received paperwork with its manual and previous count.';
    const result = await render(side('A', 'left', label), { renderer });
    const [box] = rows(result);
    assert.ok(box.lines.length > 3);
    assert.equal(box.lines.join(' '), label);
    assert.ok(box.bounds.width > 250 && box.bounds.width < 266);
    assert.equal(Math.round(box.bounds.x), 85);
    assert.equal(box.bounds.height, box.lines.length * 26 + 24);
  });

  test(`${renderer} keeps side-note destinations and axes on the correct logical pages`, async () => {
    const a = await renderPage(example, 1, { renderer });
    const b = await renderPage(example, 2, { renderer, metadata: true });
    const destinations = svg => svgToImageMap(svg).areas.map(area => area.href).filter(Boolean);
    assert.deepEqual(destinations(a.svg), [order, intake]);
    assert.deepEqual(destinations(b.svg), [collection]);
    assert.deepEqual(axes(a), axes(b));
    assert.deepEqual(extractDiagramMetadata(b.svg).model.events.at(-1).over, ['Collection', 'Register']);
  });

  test(`${renderer} carries all side-note destinations into the local booklet`, async () => {
    const pdf = (await renderPdf(example, { renderer })).toString('latin1');
    for (const href of [order, intake, collection]) assert.ok(pdf.includes(href), href);
  });
}

test('the shared note schema retains builder-authored side placement', () => {
  const event = side('A', 'left').build().events[0];
  assert.equal(event.position, 'left');
  assert.deepEqual(SequenceNoteOptionsSchema.parse({ position: 'right' }), { position: 'right' });
});

test('terminal output contains both side captions', async () => {
  const input = side('A', 'left', 'Read').note('C', 'File', { position: 'right' });
  const result = await renderText(input);
  assert.match(result.text, /Read/);
  assert.match(result.text, /File/);
});
