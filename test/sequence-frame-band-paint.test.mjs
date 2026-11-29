import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, exportXmi, parseModel, render, rendererNames, renderPageFromResult,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-frame-band-paint.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }];
const send = { type: 'message', from: 'Desk', to: 'Tray', label: 'Sign receipt' };
const model = (events) => ({ version: 1, type: 'sequence', participants, events });
const section = { type: 'section', label: 'Signed copy', style: { background: '#ceeafa' } };
const group = (events) => ({ type: 'group', label: 'Review', style: { background: '#e3edf4' }, events });
const paintBands = svg => new Map(Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.hasAttribute('data-operand-fill')).map(node => [node.getAttribute('data-operand-fill'), node.toString()]));

test('builder retains body and section style in the canonical group model', () => {
  const expected = parseModel(model([group([send, section])]));
  const builder = diagram('sequence').participant('Desk').participant('Tray')
    .group('Review', view => view.message('Desk', 'Tray', send.label).section(section.label, section.style),
      { style: { background: '#e3edf4' } });
  assert.deepEqual(builder.build(), expected);
});

for (const renderer of rendererNames) {
  test(`${renderer} gives each authored guard and visual section its own fill`, async () => {
    const options = { renderer, metadata: false };
    const drawing = await render(example, options);
    const fills = paintBands(drawing.svg);
    assert.deepEqual([...fills.keys()], ['0:0', '0:1', '1:0', '1:1']);
    for (const [key, color] of [['0:0', '#e3edf4'], ['0:1', '#ceeafa'], ['1:0', '#daede0'], ['1:1', '#fce699']])
      assert.ok(fills.get(key).includes(color), color);
    assert.equal(drawing.layout.frames[1].guards[0].alignment, 'right');
    assert.ok(drawing.svg.includes('<pattern'));
  });

  test(`${renderer} seeds band ink without changing message and guard bounds`, async () => {
    const options = { renderer, metadata: false };
    const base = await render(example, options);
    const same = await render(example, options);
    const different = await render({ ...example, seed: example.seed + 1 }, options);
    assert.equal(base.svg, same.svg);
    assert.notEqual(paintBands(base.svg).get('1:1'), paintBands(different.svg).get('1:1'));
    const position = image => image.layout.frames.map(frame => frame.guards.map(({ start, end }) => [start, end]));
    assert.deepEqual(position(base), position(different));
  });

  test(`${renderer} clips the old and new fills to their selected page bands`, async () => {
    const events = [send, { type: 'page-break', title: 'Store' }, section, send];
    const drawing = await render(model([group(events)]), { renderer, metadata: false });
    const first = renderPageFromResult(drawing, 1), second = renderPageFromResult(drawing, 2);
    const before = paintBands(first.svg), after = paintBands(second.svg);
    assert.ok(before.get('0:0').includes('#e3edf4'));
    assert.ok(!before.has('0:1'));
    assert.ok(after.get('0:1').includes('#ceeafa'));
    assert.equal(second.layout.frames[0].continued, true);
  });
}

test('style leaves the section and CombinedFragment coordinate-free in drawing interchange', () => {
  const xmi = exportXmi(example, { metadata: false });
  assert.equal(xmi.fragmentCount, 1);
  assert.equal(xmi.messageCount, 5);
  assert.deepEqual(xmi.model.events[0].events[1].style, { background: '#ceeafa' });
});
