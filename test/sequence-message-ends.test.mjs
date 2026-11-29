import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, render, renderPageFromResult, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-message-ends.json', import.meta.url)));
const message = (from, to, kind = 'sync') => ({ type: 'message', from, to, kind });
const input = (...events) => ({ type: 'sequence', participants: [{ id: 'Left' }, { id: 'Right' }], events });
const found = { kind: 'found', side: 'right', short: true };
const lost = { kind: 'lost', side: 'left' };
const boundary = { kind: 'boundary', side: 'right' };
const findings = diagram => validateModel(diagram).diagnostics.map(({ code, path }) => [code, path]);

test('known and unknown MessageEnds round-trip through JSON and the fluent builder', () => {
  const result = diagram('sequence').participant('Left').participant('Right')
    .message(found, 'Left', 'receive', { kind: 'async' })
    .message('Right', lost, 'send', { kind: 'async' })
    .message('Left', boundary, 'returned');
  const json = validateModel(input(...result.build().events));
  assert.ok(json.ok);
  assert.deepEqual(json.diagram.events, result.build().events);
  assert.deepEqual(json.diagram.participants.map(item => item.id), ['Left', 'Right']);
});

test('unknown ends cannot invent a participant or reverse their native roles', () => {
  assert.deepEqual(findings(input(message('Left', found), message(lost, 'Right'), message(found, lost))), [
    ['message-endpoint-role', 'events.0.to.kind'],
    ['message-endpoint-role', 'events.1.from.kind'],
    ['message-endpoints', 'events.2'],
  ]);
  assert.deepEqual(findings(input(message('Left', boundary, 'create'))),
    [['message-lifecycle-endpoint', 'events.0']]);
});

test('uses before creation, duplicate births and use after destruction return located messages', () => {
  const bad = input(
    message('Right', 'Left'), message('Left', 'Right', 'create'), message('Left', 'Right', 'create'),
    message('Left', 'Right', 'destroy'), message('Right', 'Left'),
  );
  assert.deepEqual(findings(bad), [
    ['uncreated-lifeline', 'events.0.from'], ['duplicate-create', 'events.2'], ['destroyed-lifeline', 'events.4.from'],
  ]);
  assert.deepEqual(findings(input({ ...message('Left', 'Right', 'create'), lifecycle: 'destroy' })),
    [['message-lifecycle', 'events.0.lifecycle']]);
});

test('creation moves the header to the receive row and destruction ends its lifeline there', async () => {
  const { layout, svg } = await render(example);
  const ticket = layout.lifelines.find(line => line.participant.id === 'Ticket');
  assert.equal(ticket.headerY + ticket.headerHeight / 2, layout.rows[1].y);
  assert.equal(ticket.start, ticket.headerY + ticket.headerHeight);
  assert.equal(ticket.end, layout.rows[4].y);
  assert.match(svg, /data-message="issue" data-kind="create" data-target-marker="open"[^]*?stroke-dasharray="6 5"/);
  assert.match(svg, /data-sequence-destruction="Ticket"/);
  assert.match(svg, /data-footbox="Ticket"/);
});

test('found and lost endpoints each draw one unknown glyph with the correct directed head', async () => {
  const reversed = input(
    { ...message(found, 'Left', 'async'), id: 'arrived', label: 'An external caller arrived from beyond the other lifeline' },
    { ...message('Right', lost), id: 'sent' },
    { ...message('Left', boundary), id: 'view' },
  );
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(reversed, { renderer });
    assert.match(svg, /data-message="arrived" data-kind="async" data-target-marker="open"/);
    assert.match(svg, /data-message="sent" data-kind="sync" data-target-marker="none"/);
    assert.match(svg, /data-message="view" data-kind="sync" data-target-marker="triangle-filled"/);
    assert.deepEqual([...svg.matchAll(/data-unknown-occurrence="(\w+)"/g)].map(match => match[1]), ['found', 'lost']);
    assert.equal(layout.lifelines.length, 2);
    assert.ok(layout.width > layout.lifelines[1].x);
  }
});

test('spanning captions leave room for an intervening lifeline when a measured opening fits', async () => {
  const { svg, layout } = await render(example);
  const [, door] = layout.lifelines;
  const text = svg.match(/<text x="([\d.]+)"[^>]*>verify code<\/text>/);
  assert.ok(text);
  assert.ok(Math.abs(Number(text[1]) - door.x) > 35);
});

test('full and short exterior routes reserve the same measured margin with an interior attachment', async () => {
  const label = 'Confirm authorization and verify the signed receipt';
  const style = { text: { font: 'mono', size: 21 } };
  const exterior = { kind: 'boundary', side: 'left' };
  const model = (short) => ({
    type: 'sequence', seed: 47,
    participants: [{ id: 'Left' }, { id: 'Middle' }, { id: 'Right' }],
    events: [
      { type: 'message', from: { ...exterior, short }, to: 'Middle', label, style },
      { type: 'message', from: 'Left', to: 'Right', label: 'File receipt' },
    ],
  });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const full = await render(model(false), { renderer });
    const short = await render(model(true), { renderer });
    const width = Math.max(...full.layout.rows[0].captionRows.map(row => row.width));
    assert.equal(full.layout.lifelines[0].x, width + 60 + 48);
    assert.deepEqual(full.layout.lifelines, short.layout.lifelines);
    assert.equal(short.layout.width, full.layout.width);
    assert.equal(short.layout.rows[0].event.to, 'Middle');
    assert.notEqual(short.svg, full.svg);
  }
});

test('one outer margin survives a page cut and the other stops before the duration gutter', async () => {
  const left = { kind: 'found', side: 'left', short: true };
  const right = { kind: 'lost', side: 'right', short: true };
  const caption = 'Confirm authorization and verify the signed receipt';
  const style = { text: { font: 'mono', size: 21 } };
  const builder = diagram('sequence', { seed: 47 }).participant('Left').participant('Right')
    .message(left, 'Left', caption, { style, anchor: 'accept' }).pageBreak('Filing')
    .message('Right', right, caption, { style, anchor: 'filed' });
  const model = builder.build();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const plain = await render(model, { renderer });
    const interval = await render({
      ...model, events: [...model.events, { type: 'duration', from: 'accept', to: 'filed', label: 'Authorization interval' }],
    }, { renderer });
    const [a, b] = plain.layout.lifelines;
    assert.equal(plain.layout.width, Math.ceil(b.x + a.x));
    assert.equal(interval.layout.contentWidth, plain.layout.width);
    assert.deepEqual(interval.layout.lifelines, plain.layout.lifelines);
    const selected = renderPageFromResult(interval, 2).layout;
    assert.deepEqual(selected.lifelines.map(line => line.x), [a.x, b.x]);
    assert.equal(selected.durations[0].toY, selected.rows[0].y);
  }
});
