import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, parseModel, render, renderPageFromResult, renderText, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-delays.json', import.meta.url), 'utf8'));
const participant = id => ({ id, label: id });
const send = { type: 'message', from: 'Desk', to: 'Tray', label: 'Verify receipt' };
const reply = { type: 'message', from: 'Tray', to: 'Desk', label: 'File receipt', kind: 'reply' };
const delay = (label = 'Wait for authorization') => ({ type: 'delay', label });
const model = (events, fields = {}) => ({ version: 1, type: 'sequence', participants: [participant('Desk'), participant('Tray')], events, ...fields });
const tags = ({ svg }, attribute, value) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.getAttribute(attribute) === value);

test('builder delay defaults to an ellipsis and preserves an explicit empty label', () => {
  const result = diagram('sequence').participant('Desk').participant('Tray').delay().delay('').build();
  assert.deepEqual(result, parseModel(model([delay('…'), delay('')])));
});

for (const renderer of rendererNames) {
  test(`${renderer} reserves a measured delay without breaking the execution or counter in the example`, async () => {
    const drawing = await render(example, { renderer });
    const [first, pause, last] = drawing.layout.rows;
    assert.deepEqual([first.number, last.number], [7, 8]);
    assert.deepEqual([pause.event.type, pause.y, pause.delayEnd, last.y], ['delay', 222, 298, 298]);
    assert.deepEqual(pause.lines, ['Wait for approval', 'Review the authorization']);
    assert.deepEqual(drawing.layout.executions.map(({ start, end }) => [start, end]), [[150, 298]]);
    assert.equal(tags(drawing, 'data-lifeline-segment', 'delay').length, 2);
    const [group] = tags(drawing, 'data-event', 'delay');
    assert.match(group.toString(), /paint-order="stroke fill"/);
  });

  test(`${renderer} switches to the delay dash pattern and restores the ordinary Lifeline`, async () => {
    const result = await render(model([send, delay(), reply]), { renderer });
    const delayInk = tags(result, 'data-lifeline-segment', 'delay');
    assert.ok(delayInk.every(node => node.toString().includes('stroke-dasharray="1 4"')));
    const normal = tags(result, 'data-lifeline-segment', 'normal');
    assert.equal(normal.length, 4);
    assert.ok(normal.every(node => !node.toString().includes('stroke-dasharray="1 4"')));
  });

  test(`${renderer} keeps the pause inside the selected logical page`, async () => {
    const drawing = await render(model([send, { type: 'page-break', title: 'Archive' }, delay(), reply]), { renderer });
    const first = renderPageFromResult(drawing, 1);
    const second = renderPageFromResult(drawing, 2);
    assert.equal(tags(first, 'data-lifeline-segment', 'delay').length, 0);
    assert.equal(tags(second, 'data-lifeline-segment', 'delay').length, 2);
    const [pause, following] = second.layout.rows;
    assert.equal(pause.delayEnd - pause.y, 64);
    assert.equal(pause.delayEnd, following.y);
  });

  test(`${renderer} clips the delay to Lifelines that have started and are still active`, async () => {
    const drawing = await render(model([send, { type: 'destroy', participant: 'Tray' }, delay()]), { renderer });
    const [livePause] = tags(drawing, 'data-lifeline-segment', 'delay');
    assert.equal(tags(drawing, 'data-lifeline-segment', 'delay').length, 1);
    assert.equal(livePause.getAttribute('data-lifeline'), 'Desk');
  });
}

test('drawing XMI keeps a delay passive, and terminal output preserves its caption', async () => {
  const result = exportXmi(example, { metadata: false });
  assert.equal(result.messageCount, 2);
  assert.equal(result.model.events[3].type, 'delay');
  const { text } = await renderText(example);
  assert.match(text, /Wait for approval/);
  assert.match(text, /Review the authorization/);
});
