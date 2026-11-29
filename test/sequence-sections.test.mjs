import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  diagram, exportXmi, parseModel, render, renderPageFromResult, renderText, rendererNames, validateModel,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-sections.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }];
const model = (events, fields = {}) => ({ version: 1, type: 'sequence', participants, events, ...fields });
const send = { type: 'message', from: 'Desk', to: 'Tray', label: 'Sign receipt' };
const section = (label = 'Store the copy') => ({ type: 'section', label });
const group = (events) => ({ type: 'group', label: 'Review', events });
const option = (events) => ({ type: 'fragment', operator: 'opt', operands: [{ events }] });

test('the builder emits the same ordered sections as JSON', () => {
  const built = diagram('sequence').participant('Desk').participant('Tray')
    .group('Review', view => view.message('Desk', 'Tray', 'Sign receipt').section('Store the copy').section()).build();
  assert.deepEqual(built, parseModel(model([group([send, section(), section('')])])));
});

for (const [name, input, path] of [
  ['at the root', model([section()]), 'events.0'],
  ['in a combined operand', model([option([section()])]), 'events.0.operands.0.events.0'],
  ['in a combined operand nested inside a group', model([group([option([section()])])]), 'events.0.events.0.operands.0.events.0'],
]) {
  test(`a visual section ${name} requires a direct group owner`, () => {
    assert.deepEqual(validateModel(input).diagnostics.map(({ code, path }) => [code, path]), [['sequence-section-context', path]]);
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} measures the divider, caption and next message in authored order`, async () => {
    const drawing = await render(model([group([send, section(), send])]), { renderer });
    assert.deepEqual(drawing.layout.rows.map(row => row.y), [232, 372]);
    const [frame] = drawing.layout.frames;
    assert.deepEqual([frame.y, frame.height], [150, 306]);
    assert.deepEqual(frame.guards.map(({ y, start, end, lines, divider }) => [y, start, end, lines, divider]), [
      [190, 150, 298, [], false],
      [304, 298, 456, ['[Store the copy]'], true],
    ]);
  });

  test(`${renderer} keeps the counter and activation continuous across named and unnamed sections`, async () => {
    const drawing = await render(example, { renderer });
    assert.deepEqual(drawing.layout.rows.map(row => row.number), [7, 8, 9]);
    assert.deepEqual(drawing.layout.executions.map(({ start, end }) => [start, end]), [[232, 372]]);
    const [frame] = drawing.layout.frames;
    assert.deepEqual(frame.guards.map(({ divider, lines }) => [divider, lines]), [
      [false, []], [true, ['[Store the signed copy]']], [true, []],
    ]);
  });

  test(`${renderer} keeps a section label on its authored logical page`, async () => {
    const drawing = await render(model([group([send, { type: 'page-break', title: 'Records' }, section(), send])]), { renderer });
    const first = renderPageFromResult(drawing, 1);
    const second = renderPageFromResult(drawing, 2);
    assert.ok(!first.svg.includes('[Store the copy]'));
    assert.ok(second.svg.includes('[Store the copy]'));
    assert.equal(second.layout.frames[0].continued, true);
    assert.equal(second.layout.frames[0].guards.at(-1).divider, true);
  });
}

test('group sections remain presentation controls in drawing XMI and terminal rendering', async () => {
  const interchange = exportXmi(example, { metadata: false });
  assert.equal(interchange.messageCount, 3);
  assert.doesNotMatch(interchange.xml, /InteractionOperand/);
  assert.match((await renderText(example)).text, /Store the signed copy/);
});
