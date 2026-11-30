import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

test('compact nested captions, fills and membership reach the measured view', async () => {
  const source = await readFile(new URL('../examples/sequence-box-source.ink', import.meta.url), 'utf8');
  const compiled = compileText(source);
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.sourceMap['boxes.0'], { line: 3, column: 1 });
  assert.deepEqual(compiled.sourceMap['boxes.1'], { line: 5, column: 3 });
  const model = parseText(source);
  assert.deepEqual(model.boxes.map(box => [box.label, box.participants, box.style.background]), [
    ['Pickup service', ['Desk', 'Locker'], '#add8e6'],
    ['Controlled compartment', ['Locker'], '#fffff0'],
  ]);
  assert.deepEqual(model.events.map(event => [event.from, event.to]), [['Desk', 'Locker'], ['Desk', 'Archive']]);
  const { layout } = await render(model);
  assert.deepEqual(layout.boxes.map(box => box.depth), [0, 1]);
});

test('a first reference joins the open scopes and explicit redeclaration can move an existing ID', () => {
  const source = [
    'participant "Pickup desk" as Desk',
    'box "Service" #red-blue',
    'Desk -> Locker: Open the compartment',
    'participant Desk',
    'endbox',
    'participant Locker',
    'box -> Desk: File the receipt',
  ].join('\n');
  const model = parseText(source);
  assert.deepEqual(model.boxes, [{
    label: 'Service', participants: ['Desk'],
    style: { background: { kind: 'linear-gradient', direction: 'vertical', from: 'red', to: 'blue' }, fill: 'solid' },
  }]);
  assert.deepEqual(model.participants.map(participant => [participant.id, participant.label]), [
    ['Desk', 'Pickup desk'], ['Locker', undefined], ['box', undefined],
  ]);
});

test('box refusals and implicit endings retain their physical source origins', () => {
  const options = {
    sourceName: 'pickup.ink',
    include: createMemoryIncludeResolver({
      'scope.ink': '  box "Pickup" #red-#blue\nparticipant Desk',
    }),
  };
  const rejected = compileText('!include scope.ink', options);
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.diagnostics.map(row => [row.code, row.location.file, row.location.line, row.location.column]),
    [['text-syntax', 'scope.ink', 1, 21]]);
  const partial = compileText('box "Unused"\nend box\nbox "Service"\nparticipant Desk');
  assert.equal(partial.ok, true);
  assert.deepEqual(partial.diagnostics.map(row => [row.code, row.location.line]),
    [['sequence-empty-box', 1], ['sequence-implicit-box-end', 3]]);
});
