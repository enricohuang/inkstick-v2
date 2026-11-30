import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, render } from '@inkstick/core';

test('builder appends nested boxes to the constructor scopes', () => {
  const existing = [{ participants: ['Desk', 'Locker'] }];
  const model = diagram('sequence', { boxes: existing })
    .participant('Desk').participant('Locker')
    .box(['Locker'], 'Compartment', { background: 'ivory', fill: 'solid' })
    .message('Desk', 'Locker', 'Open')
    .build();
  assert.equal(existing.length, 1);
  assert.deepEqual(model.boxes, [
    { participants: ['Desk', 'Locker'] },
    { participants: ['Locker'], label: 'Compartment', style: { background: 'ivory', fill: 'solid' } },
  ]);
  assert.deepEqual([model.events[0].from, model.events[0].to], ['Desk', 'Locker']);
});

test('builder preserves optional captions and checks unknown members at build time', () => {
  const builder = diagram('sequence').participant('Desk').participant('Store')
    .box(['Desk'], '').box(['Store']);
  assert.deepEqual(builder.build().boxes, [
    { participants: ['Desk'], label: '' },
    { participants: ['Store'] },
  ]);
  builder.box(['Missing']);
  assert.throws(() => builder.build(), error => error.diagnostics.some(row => row.path === 'boxes.2.participants.0'));
});

test('builder box fills and members reach both renderers', async () => {
  const model = diagram('sequence').participant('Desk').participant('Store')
    .box(['Desk'], 'Pickup service', { background: 'lightblue', fill: 'solid' })
    .message('Desk', 'Store', 'File')
    .build();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer });
    assert.deepEqual(layout.boxes.map(box => box.participants), [['Desk']]);
    assert.match(svg, /data-participant-box="Desk"/);
  }
});
