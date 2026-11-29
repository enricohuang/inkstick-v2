import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, extractDiagramMetadata, parseModel, ParticipantSchema, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-participant-order.json', import.meta.url), 'utf8'));
const order = ({ layout }) => layout.lifelines.map(line => line.participant.id);
const authored = ['Desk', 'Archive', 'Register'];
const shown = ['Register', 'Archive', 'Desk'];
const request = example.events[0];
const roster = participants => ({ ...example, participants, events: [request] });

for (const number of [-2147483647, 0, 2147483647]) {
  test(`accepts the signed canonical order ${number}`, () => {
    assert.equal(ParticipantSchema.parse({ id: 'Desk', order: number }).order, number);
  });
}

test('the participant schema requires an integer within the documented supported range', () => {
  for (const value of [-2147483648, 2147483648, 2.5, '2', null])
    assert.equal(ParticipantSchema.safeParse({ id: 'Desk', order: value }).success, false);
});

test('a builder can retain ordered participant options in canonical JSON', () => {
  const built = diagram('sequence').participant('Desk', 'Dispatch desk', { order: 5 })
    .participant('Register', 'Stock register', { order: -3 }).message('Desk', 'Register', 'Count').build();
  assert.deepEqual(built.participants.map(participant => [participant.id, participant.order]), [['Desk', 5], ['Register', -3]]);
});

test('canonical normalization keeps the authored roster and orders', () => {
  const model = parseModel(example);
  assert.deepEqual(model.participants.map(participant => participant.id), authored);
  assert.deepEqual(model.participants.map(participant => participant.order), [30, undefined, -10]);
});

test('an omitted order uses the same display rank as zero', async () => {
  const input = roster([{ id: 'Desk', order: 0 }, { id: 'Archive' }, { id: 'Register', order: -1 }]);
  assert.deepEqual(order(await render(input)), ['Register', 'Desk', 'Archive']);
});

test('equal positive orders keep authored order inside the tied rank', async () => {
  const input = roster([{ id: 'Desk', order: 8 }, { id: 'Archive' }, { id: 'Register', order: 8 }]);
  assert.deepEqual(order(await render(input)), ['Archive', 'Desk', 'Register']);
});

for (const renderer of rendererNames) {
  test(`${renderer} orders visible axes while preserving authored message endpoint roles`, async () => {
    const result = await render(example, { renderer });
    assert.deepEqual(order(result), shown);
    const first = result.layout.rows[0].event;
    assert.deepEqual([first.from, first.to], ['Desk', 'Register']);
    assert.ok(result.layout.lifelines.find(line => line.participant.id === first.from).x
      > result.layout.lifelines.find(line => line.participant.id === first.to).x);
  });

  test(`${renderer} applies display order to the headers and footboxes on every selected page`, async () => {
    const diagram = await render(example, { renderer });
    for (const page of [1, 2]) {
      const result = renderPageFromResult(diagram, page);
      assert.deepEqual(order(result), shown);
      assert.deepEqual([...result.svg.matchAll(/data-footbox="([^"]+)"/g)].map(match => match[1]), shown);
    }
  });

  test(`${renderer} spans the displayed roster in an across note`, async () => {
    const result = await render(example, { renderer });
    const note = result.layout.rows.find(row => row.event.type === 'note');
    const [first, , last] = result.layout.lifelines;
    assert.deepEqual(note.event.over, authored);
    assert.equal(note.bounds.x, first.x - first.width / 2);
    assert.equal(note.bounds.x + note.bounds.width, last.x + last.width / 2);
  });

  test(`${renderer} retains participant order and canonical identities in recoverable metadata`, async () => {
    const { svg } = await render(example, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(svg);
    assert.deepEqual(model.participants.map(participant => participant.id), authored);
    assert.deepEqual(model.events[1].over, authored);
    assert.deepEqual(model.participants.map(participant => participant.order), [30, undefined, -10]);
  });

  test(`${renderer} applies authored order to the roster selected by hide unlinked`, async () => {
    const result = await render({ ...example, view: { unlinked: 'hide' } }, { renderer });
    assert.deepEqual(order(result), ['Register', 'Desk']);
    assert.deepEqual(result.layout.rows.find(row => row.event.type === 'note').event.over, ['Desk', 'Register']);
  });
}
