import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, textCapabilities, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-parallel-note-source.ink', import.meta.url), 'utf8');

test('note prefix retains marker and caption source locations in separate fields', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const [inline, block] = result.input.events.filter(event => event.type === 'note');
  assert.equal(inline.parallel, true);
  assert.equal(inline.shape, 'rectangle');
  assert.equal(inline.style.background, '#add8e6');
  assert.equal(block.parallel, true);
  assert.equal(block.label, 'Check the receipt against the manifest');
  assert.deepEqual(result.sourceMap['events.3.parallel'], { line: 9, column: 1 });
  assert.equal(result.sourceMap['events.3.label'].line, 10);
  assert.ok(textCapabilities.sequenceNotes.canonical.includes('parallel'));
});

test('the combined note alignment spelling preserves both validation addresses', () => {
  const result = validate('sequence\nDesk -> Dock: Load\n  & / note over Dock: Check receipt');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code,row.path,row.location.line,row.location.column]), [
    ['sequence-note-alignment','events.1',3,3],
    ['sequence-note-alignment','events.1.parallel',3,3],
  ]);
});

for (const renderer of rendererNames) test(renderer + ' places a compact note from the same measured anchor', async () => {
  const result = await render(example, { renderer });
  const [pickup, receipt, report, check, filed] = result.layout.rows;
  assert.equal(receipt.y + receipt.bounds.height / 2, pickup.y);
  assert.equal(check.noteAnchorY, report.y);
  assert.ok(check.y > check.noteAnchorY);
  assert.ok(filed.y > check.y + check.bounds.height);
});
