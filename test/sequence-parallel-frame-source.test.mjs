import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, textCapabilities } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-parallel-frame-source.ink', import.meta.url), 'utf8');

test('compact sibling groups retain the authored parallel marker and measured frame alignment', async () => {
  const source = compileText(example);
  assert.ok(source.ok, JSON.stringify(source.diagnostics));
  const parallel = source.input.events[1];
  assert.equal(parallel.parallel, true);
  assert.deepEqual(source.sourceMap['events.1.parallel'], { line: 10, column: 1 });
  const { layout } = await render(example);
  assert.equal(layout.frames[0].y, layout.frames[1].y);
  assert.ok(layout.frames[1].x > layout.frames[0].x + layout.frames[0].width);
  assert.ok(layout.rows.at(-1).y > layout.frames[1].y + layout.frames[1].height);
  assert.equal(textCapabilities.sequenceParallelFrames.field, 'parallel');
});

test('a prefixed fragment retains the guards and a prefixed partition retains its notation', () => {
  const source = `sequence
Desk -> Dock: Load
  & alt Cleared
Desk -> Dock: Proceed
else Deferred
Desk -> Dock: Wait
end
& partition Review
Desk -> Dock: Resume
end`;
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const [, fragment, partition] = result.input.events;
  assert.equal(fragment.operator, 'alt');
  assert.equal(fragment.parallel, true);
  assert.deepEqual(fragment.operands.map(operand => operand.guard), ['Cleared','Deferred']);
  assert.equal(partition.parallel, true);
  assert.equal(partition.notation, 'partition');
  assert.deepEqual(result.sourceMap['events.1.parallel'], { line: 3, column: 3 });
  assert.equal(result.sourceMap['events.2.parallel'].line, 8);
});

test('a parallel prefix on a frame closer remains a syntax error', () => {
  const result = compileText('sequence\ngroup Review\nDesk -> Dock: Load\n  & end');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(result.diagnostics[0].location, { line: 4, column: 3 });
});
