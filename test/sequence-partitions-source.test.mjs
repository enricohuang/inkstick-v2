import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  compileText, parseSequenceText, render, rendererNames, validate,
} from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-partitions-source.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray: Verify receipt';
const reply = 'Tray --> Desk: Signed receipt';
const source = (...lines) => lines.join('\n') + '\n';

for (const label of ['Receive parcel [intake]', '[Receiving]', '"Quoted" [Receipts]', 'Review {incoming}']) {
  test(`partition keeps ${label} as its one display heading`, () => {
    const input = parseSequenceText(source('PARTITION ' + label, send, 'END PARTITION'));
    const [frame] = input.events;
    assert.equal(frame.notation, 'partition');
    assert.equal(frame.label, label);
    assert.equal(frame.secondaryLabel, undefined);
  });
}

test('a partition remains a message participant when followed by an arrow', () => {
  const input = parseSequenceText(source('partition -> Tray: Message', 'Tray --> partition: Reply'));
  assert.deepEqual(input.events.map(({ type, from, to }) => [type, from, to]), [
    ['message', 'partition', 'Tray'], ['message', 'Tray', 'partition'],
  ]);
});

test('nested combined operands keep the partition and later message in their own branches', () => {
  const input = parseSequenceText(source('alt Available', 'partition Receipt', send, 'end', 'else Wait', reply, 'end'));
  const [frame] = input.events;
  assert.deepEqual(frame.operands.map(operand => operand.events.map(event => event.notation ?? event.type)), [
    ['partition'], ['message'],
  ]);
});

test('physical locations resolve the heading and expanded display rows', () => {
  const heading = String.raw`  partition  Receipt\nArchive [intake]`;
  const compiled = compileText(source('!procedure $receipt()', heading, send, 'end', '!endprocedure', '$receipt()'),
    { sourceName: 'partitions.ink' });
  assert.ok(compiled.ok);
  const pathname = 'events.0.label';
  assert.equal(compiled.sourceMap[pathname].column, heading.indexOf('Receipt') + 1);
  const secondRow = compiled.sourceMap[pathname + '.$display.1'];
  assert.equal(secondRow.line, 2);
  assert.equal(secondRow.column, heading.indexOf('Archive') + 1);
  assert.deepEqual(secondRow.displayOrigins[0].location.expansionTrace, [{ line: 6, column: 1, file: 'partitions.ink' }]);
});

test('an empty heading and implicit close provide separate located warnings', () => {
  const checked = validate(source('@startuml', '  partition', send, '@enduml'), { sourceName: 'parcel.ink' });
  assert.equal(checked.ok, true);
  assert.deepEqual(checked.diagnostics.map(({ code, path, location }) => [code, path, location]), [
    ['sequence-empty-partition', '$', { line: 2, column: 3, file: 'parcel.ink' }],
    ['sequence-implicit-partition-end', 'events.0', { line: 2, column: 3, file: 'parcel.ink' }],
  ]);
});

test('the Teoz pragma keeps the compact intermediate model unchanged', () => {
  const body = ['partition Intake [receipt]', send, 'end'];
  assert.deepEqual(parseSequenceText(source('!pragma teoz true', ...body)), parseSequenceText(source(...body)));
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the compact partition example with the canonical model`, async () => {
    const input = parseSequenceText(example);
    const options = { renderer, metadata: false };
    const rendered = await render(example, options);
    assert.equal(rendered.svg, (await render(input, options)).svg);
    assert.deepEqual(rendered.layout.frames.map(({ operator }) => operator), ['partition', 'group', 'partition']);
    assert.deepEqual(rendered.layout.frames.map(({ headerLines }) => headerLines[0]), [
      'Receive the parcel [intake]', 'Receipt audit', 'Store the receipt',
    ]);
    assert.deepEqual(rendered.layout.rows.map(row => row.number), [3, 4, 5]);
  });
}
