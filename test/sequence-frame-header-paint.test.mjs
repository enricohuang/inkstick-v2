import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, parseModel, render, rendererNames, renderPageFromResult, SequenceHeaderStyleSchema,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-frame-header-paint.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }];
const send = { type: 'message', from: 'Desk', to: 'Tray', label: 'Check receipt' };
const section = (headerStyle, style, events = [send]) => ({ type: 'group', label: 'Review', headerStyle, style, events });
const model = (events) => ({ version: 1, type: 'sequence', participants, events });
const body = { color: '#345678', background: '#e2eef7' };
const heading = { color: '#893120', background: '#f9e2a2' };
const strokes = (svg, color) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('path'))
  .filter(path => path.getAttribute('stroke') === color);

test('header style validates the independent option and retains builder paint', () => {
  assert.equal(SequenceHeaderStyleSchema.safeParse({ inherit: false, ...heading }).success, true);
  assert.equal(SequenceHeaderStyleSchema.safeParse({ inherit: 'false' }).success, false);
  const expected = parseModel(model([section({ inherit: false, ...heading }, body)]));
  const graph = diagram('sequence').participant('Desk').participant('Tray')
    .group('Review', group => group.message('Desk', 'Tray', send.label), { headerStyle: { inherit: false, ...heading }, style: body });
  assert.deepEqual(graph.build(), expected);
});

for (const renderer of rendererNames) {
  test(`${renderer} paints independent body and tab fields in the runnable input`, async () => {
    const options = { renderer, metadata: false };
    const drawing = await render(example, options);
    const [partition, branch] = drawing.layout.frames;
    assert.deepEqual(partition.headerStyle, example.events[0].headerStyle);
    assert.deepEqual(branch.headerStyle, example.events[1].headerStyle);
    for (const color of ['#345678', '#e1eef6', '#783500', '#f9e29e', '#bfecd0', '#eff7e5'])
      assert.ok(drawing.svg.includes(color), color);
    assert.ok(drawing.svg.includes('<linearGradient'));
    assert.deepEqual(drawing.layout.rows.map(row => [row.event.from, row.event.to]), [['Desk', 'Tray'], ['Tray', 'Desk']]);
  });

  test(`${renderer} resolves the tab's inherited and independent outline widths`, async () => {
    const options = { renderer, metadata: false };
    const inherited = await render(model([section(heading, { ...body, width: 0 })]), options);
    const separate = await render(model([section({ ...heading, inherit: false }, { ...body, width: 0 })]), options);
    assert.ok(inherited.svg.includes(heading.background));
    assert.ok(separate.svg.includes(heading.background));
    assert.ok(!inherited.svg.includes(heading.color));
    assert.ok(separate.svg.includes(heading.color));
    assert.ok(!separate.svg.includes(body.color));
  });

  test(`${renderer} inherits dash on the tab and can independently clear it`, async () => {
    const options = { renderer, metadata: false };
    const dashed = { ...body, dash: [4, 2, 1, 2] };
    const inherited = await render(model([section(heading, dashed)]), options);
    const separate = await render(model([section({ ...heading, inherit: false }, dashed)]), options);
    const targetStroke = '4 2 1 2';
    assert.ok(strokes(inherited.svg, heading.color).some(path => path.getAttribute('stroke-dasharray') === targetStroke));
    assert.ok(strokes(separate.svg, heading.color).length > 0);
    assert.ok(!strokes(separate.svg, heading.color).some(path => path.getAttribute('stroke-dasharray') === targetStroke));
    assert.ok(strokes(separate.svg, body.color).some(path => path.getAttribute('stroke-dasharray') === targetStroke));
  });

  test(`${renderer} keeps the tab paint on the opening page`, async () => {
    const options = { renderer, metadata: false };
    const drawing = await render(model([section(heading, body, [send, { type: 'page-break', title: 'Receipt' }, send])]), options);
    const first = renderPageFromResult(drawing, 1);
    const second = renderPageFromResult(drawing, 2);
    assert.ok(first.svg.includes(heading.background));
    assert.ok(!second.svg.includes(heading.background));
    assert.ok(second.svg.includes(body.background));
  });
}
