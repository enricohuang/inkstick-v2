import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, parseModel, render, renderPageFromResult, renderText, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-dividers.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }];
const model = (events, fields = {}) => ({ version: 1, type: 'sequence', participants, events, ...fields });
const message = { type: 'message', from: 'Desk', to: 'Tray', label: 'Check receipt' };
const divider = (label = 'Archive stage') => ({ type: 'divider', label });

test('builder divider emits the canonical ordered view event', () => {
  const builder = diagram('sequence').participant('Desk').participant('Tray')
    .divider('Archive stage').message('Desk', 'Tray', 'Check receipt');
  assert.deepEqual(builder.build(), parseModel(model([divider(), message])));
});

for (const renderer of rendererNames) {
  test(`${renderer} centers the measured divider badge and reserves a row`, async () => {
    const result = await render(model([divider(), message]), { renderer });
    const [row, send] = result.layout.rows;
    assert.deepEqual([row.event.type, row.y, send.y], ['divider', 150, 216]);
    assert.equal(row.bounds.x + row.bounds.width / 2, result.layout.width / 2);
    assert.deepEqual(row.lines, ['Archive stage']);
    assert.equal(row.bounds.height, 26);
    const document = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const frame = Array.from(document.getElementsByTagName('g')).find(node => node.getAttribute('data-event') === 'divider');
    const text = frame.getElementsByTagName('text')[0];
    assert.equal(text.getAttribute('text-anchor'), 'middle');
    assert.equal(Number(text.getAttribute('x')), result.layout.width / 2);
  });

  test(`${renderer} preserves numbering and active spans across the runnable dividers`, async () => {
    const result = await render(example, { renderer });
    assert.deepEqual(result.layout.rows.map(row => [row.event.type, row.y]), [
      ['divider', 150], ['message', 216], ['divider', 288], ['message', 354],
    ]);
    assert.deepEqual(result.layout.rows.filter(row => row.event.type === 'message').map(row => row.number), [8, 9]);
    assert.deepEqual(result.layout.executions.map(({ start, end }) => [start, end]), [[216, 354]]);
  });

  test(`${renderer} shifts a multiline divider and its caption with the selected page`, async () => {
    const whole = await render(model([message, { type: 'page-break', title: 'Copy' }, divider('Archive\nRetain receipts'), message]), { renderer });
    const first = renderPageFromResult(whole, 1);
    const second = renderPageFromResult(whole, 2);
    assert.equal(first.layout.rows.some(row => row.event.type === 'divider'), false);
    assert.equal(second.layout.rows[0].event.type, 'divider');
    assert.deepEqual(second.layout.rows[0].lines, ['Archive', 'Retain receipts']);
    assert.equal(second.layout.rows[1].y - second.layout.rows[0].y, 92);
  });
}

test('drawing XMI retains divider authorship while exposing its two messages', async () => {
  const result = exportXmi(example, { metadata: false });
  assert.equal(result.messageCount, 2);
  assert.equal(result.fragmentCount, 0);
  assert.equal(result.model.events[1].type, 'divider');
  assert.match((await renderText(example)).text, /accepted receipt/);
});
