import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, render, validateModel } from '@inkstick/core';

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
  assert.doesNotMatch(svg, /data-footbox="Ticket"/);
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
