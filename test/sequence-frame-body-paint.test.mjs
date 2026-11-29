import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-frame-body-paint.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }];
const send = { type: 'message', from: 'Desk', to: 'Tray', label: 'Check signature' };
const group = (style, events = [send]) => ({ type: 'group', label: 'Verify', style, events });
const model = (events, fields = {}) => ({ version: 1, type: 'sequence', participants, events, ...fields });
const shapes = (svg, name) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName(name));
const frameBounds = (image) => image.layout.frames.map(({ x, y, width, height }) => [x, y, width, height]);

test('group, partition and fragment builders preserve their canonical paint options', () => {
  const blue = { color: '#345678' };
  const gold = { background: '#ffeebb', fill: 'solid' };
  const operands = [{ events: [send] }];
  const builder = diagram('sequence').participant('Desk').participant('Tray')
    .group('Verify', events => events.message('Desk', 'Tray', send.label), { style: blue })
    .partition('Store', events => events.message('Desk', 'Tray', send.label), { style: gold })
    .fragment('opt', [{ build: events => events.message('Desk', 'Tray', send.label) }], { style: blue });
  assert.deepEqual(builder.build(), parseModel(model([
    group(blue), { ...group(gold), label: 'Store', notation: 'partition' },
    { type: 'fragment', operator: 'opt', style: blue, operands },
  ])));
});

for (const renderer of rendererNames) {
  test(`${renderer} retains frame and message geometry through body paint`, async () => {
    const options = { renderer, metadata: false };
    const plain = await render({ ...example, events: example.events.map(({ style, ...body }) => body) }, options);
    const painted = await render(example, options);
    assert.deepEqual(frameBounds(painted), frameBounds(plain));
    assert.deepEqual(painted.layout.rows.map(row => [row.event.from, row.event.to, row.y]),
      plain.layout.rows.map(row => [row.event.from, row.event.to, row.y]));
    assert.ok(painted.svg.includes('#345678') && painted.svg.includes('#e4f2fd'));
    assert.ok(painted.svg.includes('stroke-dasharray="6 3"'));
    const [gradient] = shapes(painted.svg, 'linearGradient');
    assert.deepEqual(Array.from(gradient.getElementsByTagName('stop'), node => node.getAttribute('stop-color')), ['#e5f3d6', '#f7f2c6']);
  });

  test(`${renderer} keeps outline-only, fill-only and cleared fill independent`, async () => {
    const options = { renderer, metadata: false };
    const outline = await render(model([group({ color: '#345678' })]), options);
    assert.ok(outline.svg.includes('#345678'));
    assert.ok(!shapes(outline.svg, 'path').some(path => path.getAttribute('fill') === '#345678'));
    const fill = await render(model([group({ color: '#345678', background: '#ffeebb', width: 0 })]), options);
    assert.ok(fill.svg.includes('#ffeebb'));
    assert.ok(!fill.svg.includes('#345678'));
    const clear = await render(model([group({ color: '#345678', background: '#ffeebb', fill: 'none' })]), options);
    assert.ok(!clear.svg.includes('#ffeebb'));
  });

  test(`${renderer} assigns frame patterns a stable seed and supports a changed seed`, async () => {
    const options = { renderer, metadata: false };
    const input = model([group({ color: 'blue', fill: 'dots' })], { seed: 17 });
    const first = await render(input, options);
    const again = await render(input, options);
    const changed = await render({ ...input, seed: 31 }, options);
    const pattern = image => shapes(image.svg, 'pattern').map(node => node.getAttribute('id'));
    assert.deepEqual(pattern(first), pattern(again));
    assert.notEqual(pattern(first).length, 0);
    assert.notDeepEqual(pattern(first), pattern(changed));
    assert.deepEqual(frameBounds(first), frameBounds(changed));
  });

  test(`${renderer} keeps the body underlay on a continued logical page`, async () => {
    const options = { renderer, metadata: false };
    const input = model([group({ background: '#ffeebb' }, [send, { type: 'page-break', title: 'Continue' }, send])]);
    const image = await render(input, options);
    const next = renderPageFromResult(image, 2);
    assert.equal(next.layout.frames[0].continued, true);
    assert.equal(next.layout.frames[0].style.background, '#ffeebb');
    assert.ok(next.svg.includes('#ffeebb'));
  });
}
