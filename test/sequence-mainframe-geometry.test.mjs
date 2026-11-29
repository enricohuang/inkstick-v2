import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, renderPageFromResult, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-mainframe-geometry.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk' }, { id: 'Tray' }];
const send = { type: 'message', from: 'Desk', to: 'Tray', label: 'Confirm receipt' };
const value = (label, events = [send], fields = {}) =>
  ({ version: 1, type: 'sequence', participants, mainframe: { label }, events, ...fields });

for (const renderer of rendererNames) {
  test(`${renderer} measures the authored Interaction heading inside its tab`, async () => {
    const drawing = await render(value('sd Receipt review'), { renderer });
    const { mainframe, contentWidth, width, height, rows } = drawing.layout;
    assert.deepEqual([contentWidth, width, height], [452, 464, 378]);
    assert.deepEqual([mainframe.x, mainframe.y, mainframe.width, mainframe.height, mainframe.headerHeight], [16, 16, 432, 346, 38]);
    assert.deepEqual(mainframe.lines, ['sd Receipt review']);
    assert.equal(rows[0].y, 204);
    const tree = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const frame = Array.from(tree.getElementsByTagName('g')).find(node => node.getAttribute('data-mainframe') === 'sequence');
    const headings = Array.from(frame.getElementsByTagName('text')).map(node => node.textContent);
    assert.deepEqual(headings, ['sd Receipt review']);
  });

  test(`${renderer} sizes the empty Interaction from its authored tab`, async () => {
    const drawing = await render(value('Receipt review\nRound two', [], { participants: [] }), { renderer });
    const { mainframe, width, height, lifelines } = drawing.layout;
    assert.equal(lifelines.length, 0);
    assert.equal(height, 128);
    assert.equal(width, Math.ceil(Math.max(160, mainframe.tabWidth + 44)));
    assert.deepEqual(mainframe.lines, ['Receipt review', 'Round two']);
  });

  test(`${renderer} keeps both the outer frame and the partition through page selection`, async () => {
    const drawing = await render(example, { renderer });
    const [first, next] = [1, 2].map(page => renderPageFromResult(drawing, page));
    assert.deepEqual(first.layout.mainframe.lines, ['sd Receipt review', 'Parcel intake']);
    assert.deepEqual(next.layout.mainframe.lines, first.layout.mainframe.lines);
    assert.equal(first.layout.mainframe.headerHeight, 64);
    assert.equal(next.layout.mainframe.height, next.layout.height - 32);
    assert.equal(next.layout.frames[0].continued, true);
    assert.equal(first.layout.frames[0].x, 28);
    assert.equal(first.layout.frames[0].width, first.layout.width - 56);
  });

  test(`${renderer} retains the Lifeline axes and content span with an outer frame`, async () => {
    const input = value('Receipt review', [{ ...send, to: { kind: 'boundary', side: 'right' } }]);
    const { mainframe, ...unframed } = input;
    const plain = await render(unframed, { renderer });
    const enclosed = await render(input, { renderer });
    assert.equal(enclosed.layout.contentWidth, plain.layout.width);
    assert.deepEqual(enclosed.layout.lifelines.map(line => line.x), plain.layout.lifelines.map(line => line.x));
  });
}
