import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { compileText, diagram, exportXmi, isDocumentSetInput, parseText, render, validateModel } from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence-page-breaks.ink', import.meta.url), 'utf8');

test('Sequence newpage stays in one versioned interaction with positioned title metadata', () => {
  const compiled = compileText(source);
  const input = parseText(source);
  assert.ok(compiled.ok);
  assert.equal(compiled.input.type, 'sequence');
  assert.equal(input.title, 'Parcel pickup');
  assert.deepEqual(input.events[2], { type: 'page-break', title: 'Collect the parcel' });
  assert.deepEqual(compiled.sourceMap['events.2.title'], { line: 7, column: 9 });
  assert.equal(isDocumentSetInput(source), false);
  const withLineBreak = parseText('A -> B: ticket\nnewpage: Finish\\npickup\nB --> A: receipt');
  assert.equal(withLineBreak.events[1].title, 'Finish\npickup');
});

test('ignore newpage applies from its source position and named lifelines preserve arrow syntax', () => {
  const model = parseText('newpage -> B\nnewpage Earlier\nignore newpage\nnewpage Later\nB --> newpage');
  assert.deepEqual(model.events.map(({ type, title }) => [type, title]), [
    ['message', undefined], ['page-break', 'Earlier'], ['message', undefined],
  ]);
  assert.equal(model.events[0].from, 'newpage');
  assert.equal(model.events[2].to, 'newpage');
});

test('builder and JSON retain executions and message numbering across a boundary', async () => {
  const builder = diagram('sequence', { numbering: true }).participant('A').participant('B')
    .message('A', 'B', 'open').activate('B', undefined, 'work')
    .pageBreak('Next').message('B', 'A', 'done', { kind: 'reply' }).deactivate('B', 'work');
  const model = builder.build();
  assert.equal(validateModel(JSON.parse(JSON.stringify(model))).ok, true);
  const image = await render(builder);
  assert.equal(image.layout.pageBreaks[0].title, 'Next');
  const y = image.layout.pageBreaks[0].y;
  assert.equal(image.layout.rows[1].y, y);
  assert.deepEqual(image.layout.rows.map(row => row.number), [1, 2]);
  assert.ok(image.layout.executions[0].start < y);
  assert.ok(image.layout.executions[0].end >= y);
});

test('a boundary inside a nested fragment preserves the whole measured interaction', async () => {
  const model = diagram('sequence').participant('A').participant('B')
    .fragment('opt', [{ guard: 'available', build: operand => operand
      .message('A', 'B', 'request').pageBreak('Inside').message('B', 'A', 'approved') }]).build();
  const image = await render(model, { renderer: 'excalidraw' });
  assert.equal(image.layout.pageBreaks[0].title, 'Inside');
  const same = structuredClone(model);
  same.events[0].operands[0].events.splice(1, 1);
  assert.equal(image.svg, (await render(same, { renderer: 'excalidraw' })).svg);
});

test('Sequence page metadata remains passive in drawing XMI', () => {
  const authored = parseText(source);
  const output = exportXmi(authored);
  assert.equal(output.messageCount, 4);
  assert.equal(output.occurrenceCount, 8);
  assert.equal(output.model.events[2].type, 'page-break');
  assert.equal(output.fragmentCount, 0);
});

test('a mainframe-only interaction can keep its display-page boundary', async () => {
  const builder = diagram('sequence').mainframe('Dispatch').pageBreak('After');
  const image = await render(builder);
  assert.deepEqual(image.layout.pageBreaks, [{ y: 0, title: 'After' }]);
});
