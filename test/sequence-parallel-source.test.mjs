import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, textCapabilities } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-parallel-source.ink', import.meta.url), 'utf8');

test('the compact prefix locates the marker separately from the endpoints and anchor', () => {
  const source = 'sequence\nDock -> Driver: Start\n  &   {file} Office -> Archive: File';
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const second = result.input.events[1];
  assert.equal(second.parallel, true);
  assert.equal(second.anchor, 'file');
  for (const [suffix, column] of [['', 3], ['.parallel', 3], ['.anchor', 7], ['.from', 14], ['.to', 24]])
    assert.deepEqual(result.sourceMap['events.1' + suffix], { line: 3, column });
  assert.equal(textCapabilities.sequenceParallelMessages.field, 'parallel');
});

test('an ampersand before return preserves the active call and numbering effects', () => {
  const result = compileText('sequence\nDock -> Driver ++: Start\n  & return Done');
  assert.ok(result.ok);
  const [, activate, reply, deactivate] = result.input.events;
  assert.equal(activate.type, 'activate');
  assert.equal(reply.kind, 'reply');
  assert.deepEqual([reply.from, reply.to, reply.parallel], ['Driver', 'Dock', true]);
  assert.equal(deactivate.type, 'deactivate');
  assert.deepEqual(result.sourceMap['events.2.parallel'], { line: 3, column: 3 });
});

test('bare and doubled ampersands and prefixed declarations identify the marker column', () => {
  for (const fragment of ['&', '&& Office -> Archive', '& participant Clerk']) {
    const result = compileText('sequence\nDock -> Driver: Start\n   ' + fragment);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 4 });
  }
});

test('the compact runnable example shares a measured send row', async () => {
  const { layout } = await render(example);
  assert.equal(layout.rows[0].y, layout.rows[1].y);
  assert.equal(layout.rows[1].number, 2);
  assert.ok(layout.rows[2].y > layout.rows[1].y);
});
