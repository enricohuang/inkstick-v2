import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render, renderPages } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/sequence-participant-boxes.json', import.meta.url), 'utf8'));

test('outer and inner boxes reserve measured captions and paint behind the lifelines', async () => {
  const model = parseModel(input);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer, metadata: true });
    const [parent, child] = layout.boxes;
    assert.deepEqual([parent.depth, child.depth], [0, 1]);
    assert.ok(parent.y < child.y && child.y < layout.lifelines[0].headerY);
    assert.ok(parent.x < child.x && child.x + child.width < parent.x + parent.width);
    assert.deepEqual(child.lines, ['Controlled', 'compartment']);
    assert.ok(svg.indexOf('data-participant-box="Desk,Locker"') < svg.indexOf('data-participant-box="Locker"'));
    assert.ok(svg.indexOf('data-participant-box="Locker"') < svg.indexOf('data-lifeline="Locker"'));
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('box membership follows visible lifelines while their semantic endpoints stay authored', async () => {
  const source = {
    ...input,
    view: { unlinked: 'hide', footbox: false },
    events: [{ type: 'message', from: 'Desk', to: 'Store', label: 'File the receipt' }],
  };
  const { layout } = await render(source);
  assert.deepEqual(layout.lifelines.map(line => line.participant.id), ['Desk', 'Store']);
  assert.deepEqual(layout.boxes.map(box => box.participants), [['Desk']]);
  assert.equal(layout.footboxY, undefined);
  assert.deepEqual(layout.rows.map(({ event }) => [event.from, event.to]), [['Desk', 'Store']]);
});

test('selected pages reuse the same box widths and fit each page bottom', async () => {
  const model = { ...input, events: [...input.events.slice(0, 1), { type: 'page-break', title: 'File the pickup' },
    ...input.events, ...input.events] };
  for (const renderer of ['inkstick', 'excalidraw']) {
    const pages = await renderPages(model, { renderer });
    assert.equal(pages.length, 2);
    assert.deepEqual(pages[0].layout.boxes.map(box => [box.x, box.width]), pages[1].layout.boxes.map(box => [box.x, box.width]));
    assert.ok(pages[0].layout.boxes[0].height < pages[1].layout.boxes[0].height);
    for (const { layout } of pages) assert.ok(layout.boxes.every(box => box.y + box.height < layout.height));
  }
});
