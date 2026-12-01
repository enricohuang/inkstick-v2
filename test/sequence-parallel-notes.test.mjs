import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, rendererNames, validate } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/sequence-parallel-notes.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) test(renderer + ' moves a colliding note and keeps its message-row anchor', async () => {
  const { layout, svg } = await render(source, { renderer });
  const [first, ledger, second, moved, reply] = layout.rows;
  assert.equal(ledger.y + ledger.bounds.height / 2, first.y);
  assert.equal(ledger.noteAnchorY, undefined);
  assert.equal(moved.noteAnchorY, second.y);
  assert.ok(moved.y > moved.noteAnchorY);
  assert.ok(reply.y > moved.y + moved.bounds.height);
  assert.equal(moved.event.parallel, true);
  assert.match(svg, /data-note-leader="3"/);
});

test('parallel note placement separates a note from the created participant head', async () => {
  const model = diagram('sequence').participant('Desk').participant('Van').participant('Archive')
    .message('Desk', 'Van', 'Start collection', { lifecycle: 'create' })
    .note('Van', 'Van ready', { parallel: true })
    .message('Van', 'Archive', 'File report').build();
  const { layout } = await render(model);
  const van = layout.lifelines.find(line => line.participant.id === 'Van');
  const note = layout.rows[1];
  assert.equal(note.noteAnchorY, layout.rows[0].y);
  assert.ok(note.y > van.headerY + van.headerHeight);
  assert.ok(layout.rows[2].y > note.y + note.bounds.height);
});

test('top and parallel alignment are mutually exclusive on one note', () => {
  const invalid = structuredClone(source);
  invalid.events[1].aligned = true;
  const result = validate(invalid);
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.some(row => row.code === 'sequence-note-alignment' && row.path === 'events.1.parallel'));
});
