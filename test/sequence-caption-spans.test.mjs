import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, render, renderPageFromResult, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-caption-spans.json', import.meta.url), 'utf8'));
const messages = events => events.filter(event => event.type === 'message');
const axes = layout => layout.lifelines.map(line => line.x);
const caption = (drawing, id) => {
  const svg = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
  const group = Array.from(svg.getElementsByTagName('g')).find(group => group.getAttribute('data-message') === id);
  return Array.from(group.getElementsByTagName('text')).find(text => text.getAttribute('aria-hidden') !== 'true');
};

for (const renderer of rendererNames) {
  test(`${renderer} adds canvas room for a long caption while keeping the participant columns compact`, async () => {
    const options = { renderer, metadata: false };
    const short = { ...example, events: example.events.map(event => event.type === 'message' ? { ...event, label: 'File' } : event) };
    const whole = await render(example, options);
    const compact = await render(short, options);
    const constrained = await render({ ...example, messageLabelSpan: 'participants' }, options);
    assert.deepEqual(axes(whole.layout), axes(compact.layout));
    assert.ok(whole.layout.width > compact.layout.width);
    assert.ok(axes(constrained.layout)[1] > axes(whole.layout)[1]);
    assert.deepEqual(whole.layout.rows[0].lines, [example.events[0].label]);
    assert.ok(constrained.layout.rows[0].lines.length > 1);
  });

  test(`${renderer} retains caption width and compact self call on the selected page`, async () => {
    const whole = await render(example, { renderer, metadata: false });
    const selected = renderPageFromResult(whole, 2);
    const [check, loop, archive] = whole.layout.rows;
    assert.ok(loop.labelX > whole.layout.lifelines[1].x);
    assert.equal(selected.layout.rows[0].labelX, loop.labelX);
    assert.equal(caption(selected, 'copy').textContent, messages(example.events)[1].label);
    assert.equal(caption(selected, 'copy').getAttribute('x'), caption(whole, 'copy').getAttribute('x'));
    assert.deepEqual([check.event.from, check.event.to, loop.event.from, loop.event.to, archive.event.to],
      ['Desk', 'Tray', 'Tray', 'Tray', 'Records']);
  });

  test(`${renderer} preserves explicit wrapping and reserves the left-loop caption on the sheet`, async () => {
    const [original] = example.events;
    const options = { renderer, metadata: false };
    const left = { ...original, to: 'Desk', selfLoopSide: 'left' };
    const wrapped = await render({ ...example, events: [{ ...left, style: { text: { wrapWidth: 155 } } }] }, options);
    const plain = await render({ ...example, events: [left] }, options);
    assert.ok(wrapped.layout.rows[0].lines.length > 1);
    assert.ok(Number(caption(plain, 'check').getAttribute('x')) >= 36);
    assert.ok(plain.layout.lifelines[0].x > 200);
  });
}

test('the builder and drawing XMI retain a selected scope for captions', () => {
  const model = diagram('sequence', { messageLabelSpan: 'diagram' }).participant('Desk').participant('Tray')
    .message('Desk', 'Tray', 'Verify the authorization').build();
  assert.equal(exportXmi(model).model.messageLabelSpan, 'diagram');
  const invalid = validateModel({ ...model, messageLabelSpan: 'page' });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].path, 'messageLabelSpan');
});
