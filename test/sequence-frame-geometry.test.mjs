import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, rendererNames, renderPageFromResult } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-frame-geometry.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk' }, { id: 'Tray' }];
const input = (events) => ({ version: 1, type: 'sequence', participants, events });
const message = (label = 'Check receipt') => ({ type: 'message', from: 'Desk', to: 'Tray', label });
const fragment = (operator, ...operands) => ({ type: 'fragment', operator, operands });
const rows = (result) => result.layout.rows.filter(row => row.event.type === 'message');
const bands = (frame) => frame.guards.map(({ y, start, end, lines, divider }) => [y, start, end, lines, divider]);

for (const renderer of rendererNames) {
  test(`${renderer} measures the opening tab, each guard and its ordered message body`, async () => {
    const result = await render(input([
      fragment('alt', { guard: 'Ready', events: [message()] }, { guard: 'Waiting', events: [message('Confirm')] }),
      message('Finish'),
    ]), { renderer });
    const [frame] = result.layout.frames;
    assert.deepEqual([frame.x, frame.y, frame.width, frame.height, frame.headerHeight], [35, 150, 382, 344, 40]);
    assert.deepEqual(rows(result).map(row => row.y), [258, 410, 536]);
    assert.deepEqual(bands(frame), [
      [190, 150, 336, ['[Ready]'], false],
      [342, 336, 494, ['[Waiting]'], true],
    ]);
  });

  test(`${renderer} leaves space for wrapped guards and zero guard rows`, async () => {
    const result = await render(input([
      fragment('alt', { guard: 'Ready\nAfter review', events: [message()] }, { events: [message('Confirm')] }),
    ]), { renderer });
    const [frame] = result.layout.frames;
    assert.deepEqual(rows(result).map(row => row.y), [284, 410]);
    assert.deepEqual(bands(frame), [
      [190, 150, 362, ['[Ready', 'After review]'], false],
      [368, 362, 494, [], true],
    ]);
  });

  test(`${renderer} preserves the enclosing operand around the runnable group`, async () => {
    const result = await render(example, { renderer });
    const [outer, group] = result.layout.frames;
    assert.deepEqual(rows(result).map(row => row.number), [7, 8, 9, 10]);
    assert.deepEqual([outer.operator, group.operator, group.x - outer.x], ['alt', 'group', 12]);
    assert.equal(outer.guards[0].end, outer.guards[1].start);
    assert.ok(group.y >= outer.guards[0].y && group.y + group.height < outer.guards[0].end);
    assert.ok(result.svg.includes('Receipt review'));
  });

  test(`${renderer} clips the measured operand across a logical page boundary`, async () => {
    const result = await render(input([fragment('alt',
      { guard: 'Ready', events: [message(), { type: 'page-break', title: 'Next' }, message('Continue')] },
      { guard: 'Waiting', events: [message('Confirm')] },
    )]), { renderer });
    assert.deepEqual(rows(result).map(row => row.y), [258, 330, 482]);
    const before = renderPageFromResult(result, 1);
    const after = renderPageFromResult(result, 2);
    assert.deepEqual(before.layout.frames[0].guards.map(band => band.lines), [['[Ready]']]);
    assert.deepEqual(after.layout.frames[0].guards.map(band => band.lines), [[], ['[Waiting]']]);
    assert.equal(after.layout.frames[0].continued, true);
  });
}
