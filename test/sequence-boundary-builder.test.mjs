import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, DiagramError, parseText, render } from '@inkstick/core';

test('external builder messages preserve each specified endpoint and ordinary message fields', () => {
  const model = diagram('sequence').participant('Desk')
    .incoming('Desk', 'Scan', { id: 'scan' })
    .outgoing('Desk', 'Close', { kind: 'reply', anchor: 'closing', short: false })
    .found('Desk', 'Signal', { side: 'right', short: true, kind: 'async' })
    .lost('Desk', 'Notify', { side: 'left', style: { color: 'seagreen' } }).build();
  const [incoming, outgoing, found, lost] = model.events;
  assert.deepEqual(incoming.from, { kind: 'boundary', side: 'left' });
  assert.equal(incoming.to, 'Desk');
  assert.equal(incoming.id, 'scan');
  assert.deepEqual(outgoing.to, { kind: 'boundary', side: 'right', short: false });
  assert.equal(outgoing.anchor, 'closing');
  assert.equal(outgoing.kind, 'reply');
  assert.deepEqual(found.from, { kind: 'found', side: 'right', short: true });
  assert.equal(found.kind, 'async');
  assert.deepEqual(lost.to, { kind: 'lost', side: 'left' });
  assert.equal(lost.style.color, 'seagreen');
  assert.deepEqual(model.participants.map(row => row.id), ['Desk']);
});

test('boundary builders match compact authoring and keep the existing unknown markers', async () => {
  const source = parseText('participant Desk\n[-> Desk: Scan\nDesk ->?: Return');
  const builder = diagram('sequence').participant('Desk')
    .incoming('Desk', 'Scan').outgoing('Desk', 'Return', { short: true });
  assert.deepEqual(builder.build().events, source.events);
  const withUnknown = builder.found('Desk', 'Signal').lost('Desk', 'Notify');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(withUnknown, { renderer });
    assert.equal(layout.lifelines.length, 1);
    assert.deepEqual([...svg.matchAll(/data-unknown-occurrence="(\w+)"/g)].map(match => match[1]), ['found', 'lost']);
  }
});

test('external builder helpers run the canonical participant and lifecycle checks', () => {
  const unknown = diagram('sequence').participant('Desk').incoming('Missing', 'Scan');
  assert.throws(() => unknown.build(), error => error instanceof DiagramError
    && error.diagnostics.some(diagnostic => diagnostic.path === 'events.0.to'));
  const creation = diagram('sequence').participant('Desk').outgoing('Desk', 'Create', { kind: 'create' });
  assert.throws(() => creation.build(), error => error instanceof DiagramError
    && error.diagnostics.some(diagnostic => diagnostic.code === 'message-lifecycle-endpoint'));
});
