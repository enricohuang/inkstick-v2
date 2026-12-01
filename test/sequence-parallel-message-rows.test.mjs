import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, rendererNames } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/sequence-parallel-message-rows.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) test(renderer + ' aligns disjoint shafts and keeps directed message identities', async () => {
  const { layout, diagnostics, svg } = await render(source, { renderer });
  const [first, second, reply] = layout.rows;
  assert.equal(first.y, second.y);
  assert.ok(reply.y > second.y);
  assert.deepEqual([first.number, second.number, reply.number], [1, 2, 3]);
  assert.equal(second.event.from, 'Archive');
  assert.equal(second.event.to, 'Office');
  assert.deepEqual(diagnostics, []);
  assert.match(svg, /data-message="retain" data-kind="sync"/);
});

test('coincident parallel shafts fall into later rows with an address inside their group', async () => {
  const builder = diagram('sequence').participant('Desk', 'Desk').participant('Dock', 'Dock');
  const model = builder.message('Desk', 'Dock', 'Alpha', { id: 'alpha' })
    .message('Dock', 'Desk', 'Beta', { id: 'beta', parallel: true, labelPosition: 'below' }).build();
  const { layout, diagnostics } = await render({ ...model, events: [{ type: 'group', label: 'Transfer', events: model.events }] });
  assert.ok(layout.rows[1].y > layout.rows[0].y);
  assert.ok(layout.rows[1].captionTop > layout.rows[1].y);
  assert.deepEqual(diagnostics.map(row => [row.code, row.path]), [['sequence-parallel-shaft-overlap', 'events.0.events.1.parallel']]);
});

test('parallel bands do not cross logical page boundaries', async () => {
  const model = structuredClone(source);
  model.events.splice(2, 0, { type: 'page-break', title: 'Retain manifest' });
  const { layout } = await render(model);
  assert.equal(layout.pageBreaks.length, 1);
  assert.deepEqual(layout.rows.map(row => row.page), [0,1,1]);
  assert.ok(layout.rows[1].y > layout.rows[0].y);
});

test('the next operand has an independent local send row', async () => {
  const model = structuredClone(source);
  const [numbering, first, second, reply] = model.events;
  model.events = [numbering, { type: 'fragment', operator: 'alt', operands: [
    { guard: 'Pickup confirmed', events: [first] },
    { guard: 'Record archived', events: [second] },
  ] }, reply];
  const { layout } = await render(model);
  assert.ok(layout.rows[1].y > layout.rows[0].y);
  assert.ok(layout.rows[2].y > layout.rows[1].y);
});
