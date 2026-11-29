import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, parseModel, render, renderPageFromResult, renderText, rendererNames, SequenceDurationSchema, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-durations.json', import.meta.url), 'utf8'));
const send = { type: 'message', from: 'Desk', to: 'Tray', label: 'Verify receipt', anchor: 'request' };
const reply = { type: 'message', from: 'Tray', to: 'Desk', kind: 'reply', label: 'Confirm receipt', anchor: 'signed' };
const duration = (from = 'request', to = 'signed', label = 'Authorization interval') => ({ type: 'duration', from, to, label });
const model = events => ({ ...example, events });
const markers = ({ svg }) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.hasAttribute('data-duration'));

test('the duration builder resolves versioned anchors and defaults an omitted caption', () => {
  const value = diagram('sequence').participant('Desk').participant('Tray').duration('request', 'signed')
    .message('Desk', 'Tray', send.label, { anchor: send.anchor }).message('Tray', 'Desk', reply.label, { anchor: reply.anchor, kind: 'reply' }).build();
  assert.deepEqual(value.events, parseModel(model([duration('request', 'signed', ''), send, reply])).events);
  assert.equal(SequenceDurationSchema.parse({ type: 'duration', from: 'request', to: 'signed' }).label, '');
});

test('the first duplicate anchor wins and unknown endpoints warn on the owning field', async () => {
  const input = model([send, { ...send, label: 'Repeat the request' }, reply, duration(), duration('missing')]);
  const check = validateModel(input);
  assert.equal(check.ok, true);
  assert.deepEqual(check.diagnostics.map(issue => [issue.code, issue.path]), [
    ['sequence-duplicate-anchor', 'events.1.anchor'], ['sequence-unknown-anchor', 'events.4.from'],
  ]);
  const result = await render(input);
  assert.equal(result.layout.durations.length, 1);
  assert.equal(result.layout.durations[0].fromY, result.layout.rows[0].y);
});

for (const renderer of rendererNames) {
  test(`${renderer} reserves measured columns without shifting the example's sending rows`, async () => {
    const options = { renderer, metadata: false };
    const drawing = await render(example, options);
    const control = await render(model(example.events.filter(event => event.type !== 'duration')), options);
    assert.deepEqual(drawing.layout.rows.map(row => row.y), control.layout.rows.map(row => row.y));
    assert.equal(drawing.layout.contentWidth, control.layout.width);
    assert.ok(drawing.layout.width > control.layout.width);
    const [first, second] = drawing.layout.durations;
    assert.deepEqual([first.fromY, first.toY, first.column], [150, 286, 0]);
    assert.deepEqual([second.fromY, second.toY, second.column], [286, 358, 1]);
    assert.deepEqual(markers(drawing).map(node => node.getAttribute('data-duration')), ['request:signed', 'signed:filed']);
  });

  test(`${renderer} reuses one duration column for disjoint intervals`, async () => {
    const next = { ...send, anchor: 'check' }, last = { ...reply, anchor: 'filed' };
    const drawing = await render(model([send, reply, next, last, duration(), duration('check', 'filed')]), { renderer });
    const [first, second] = drawing.layout.durations;
    assert.equal(first.x, second.x);
    assert.deepEqual([first.column, second.column], [0, 0]);
  });

  test(`${renderer} projects a reversed interval through logical pages`, async () => {
    const page = title => ({ type: 'page-break', title });
    const drawing = await render(model([send, page('Wait'), { ...send, anchor: 'check' }, page('Archive'), reply,
      duration('signed', 'request')]), { renderer });
    const sections = [1, 2, 3].map(index => renderPageFromResult(drawing, index));
    assert.deepEqual(sections.map(section => section.layout.durations.map(({ continuedFrom, continuedTo }) => [continuedFrom, continuedTo])), [
      [[true, false]], [[true, true]], [[false, true]],
    ]);
    assert.ok(sections.every(section => markers(section).length === 1));
  });

  test(`${renderer} draws one cap for a duration with equal endpoints`, async () => {
    const drawing = await render(model([send, reply, duration('request', 'request')]), { renderer });
    const [annotation] = drawing.layout.durations;
    assert.equal(annotation.fromY, annotation.toY);
    const [mark] = markers(drawing);
    assert.equal(mark.getElementsByTagName('path').length, 1);
  });
}

test('drawing XMI records durations as passive authoring data and terminal output retains their text', async () => {
  const result = exportXmi(example, { metadata: false });
  assert.equal(result.messageCount, 3);
  assert.equal(result.model.events[0].type, 'duration');
  assert.doesNotMatch(result.xml, /xmi:type="uml:DurationConstraint"/);
  assert.match((await renderText(example)).text, /Authorization interval/);
});
