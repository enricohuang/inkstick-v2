import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseText, render, rendererNames } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/sequence-actor.ink', import.meta.url), 'utf8');

test('explicit actors retain participant identity and alias labels through matching messages', () => {
  const model = parseText(fixture);
  assert.equal(model.type, 'sequence');
  assert.deepEqual(model.participants.map(({ id, kind, label }) => [id, kind, label]), [
    ['Recipient', 'actor', 'Parcel recipient'], ['Locker', 'participant', undefined],
  ]);
  assert.deepEqual(model.events.map(({ from, to, kind }) => [from, to, kind]), [
    ['Recipient', 'Locker', 'sync'], ['Locker', 'Recipient', 'reply'],
  ]);
});

test('both backends place messages below the measured actor heading', async () => {
  for (const renderer of rendererNames) {
    const { svg, layout } = await render(fixture, { renderer });
    assert.equal((svg.match(/data-sequence-actor="true"/g) ?? []).length, 2);
    assert.ok(layout.lifelines[0].headerHeight > layout.lifelines[1].headerHeight);
    assert.ok(layout.lifelines[0].start < layout.rows[0].y);
  }
});
