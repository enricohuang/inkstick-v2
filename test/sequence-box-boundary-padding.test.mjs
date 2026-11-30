import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseModel, render, renderPages } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-box-padding.json', import.meta.url), 'utf8'));
const gaps = layout => layout.lifelines.slice(1).map((line, index) => line.x - layout.lifelines[index].x);
const changes = (before, after) => gaps(after).map((gap, index) => Math.round(gap - gaps(before)[index]));

test('box boundary padding changes the two boundaries while retaining the inner gap', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const ordinary = await render({ ...sample, boxBoundaryPadding: 0 }, { renderer });
    const padded = await render(sample, { renderer });
    assert.deepEqual(changes(ordinary.layout, padded.layout), [36, 0, 36]);
    assert.deepEqual(padded.layout.rows.flatMap(row => row.event.type === 'message' ? [[row.event.from, row.event.to]] : []),
      [['Desk', 'Intercom'], ['Intercom', 'Locker'], ['Desk', 'Archive']]);
  }
});

test('page cuts retain the measured box boundary spacing', async () => {
  const pages = await renderPages(sample, { renderer: 'excalidraw' });
  assert.equal(pages.length, 2);
  assert.deepEqual(gaps(pages[0].layout), gaps(pages[1].layout));
});

test('box boundary padding is a bounded nonnegative scalar', () => {
  for (const value of [-1, 2147483648, '10']) {
    assert.throws(() => parseModel({ ...sample, boxBoundaryPadding: value }),
      error => error.diagnostics.some(row => row.path === 'boxBoundaryPadding'));
  }
  assert.equal(parseModel({ ...sample, boxBoundaryPadding: 7.5 }).boxBoundaryPadding, 7.5);
});
