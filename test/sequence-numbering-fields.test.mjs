import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, rendererNames, SequenceNumberingSchema, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/sequence-numbering-fields.json', import.meta.url), 'utf8'));
const start = (count, increment) => ({ type: 'numbering', action: 'start', start: count, ...(increment !== undefined && { increment }) });
const bump = field => ({ type: 'numbering', action: 'increment', field });
const message = (label = 'Confirm parcel') => ({ type: 'message', from: 'Desk', to: 'Tray', label });
const input = (events, numbering = false) => ({
  version: 1, type: 'sequence', numbering, participants: [{ id: 'Desk' }, { id: 'Tray' }], events,
});
const rows = result => result.layout.rows.filter(row => row.event.type === 'message');

for (const [count, expected] of [
  ['0', true], ['2.14;9,6:03', true], ['1'.repeat(512), true], ['1'.repeat(513), false],
  ['2..1', false], ['-1', false], ['2.1 ', false], ['2a.1', false],
]) {
  test(`a numbered Sequence validates the start ${count.length > 80 ? count.length + ' digits' : JSON.stringify(count)}`, () => {
    assert.equal(SequenceNumberingSchema.safeParse(start(count)).success, expected);
  });
}
for (const [field, expected] of [[0, true], [1, true], [-1, false], [0.25, false], [Number.MAX_SAFE_INTEGER + 1, false]]) {
  test(`a field increment validates index ${field}`, () => {
    assert.equal(SequenceNumberingSchema.safeParse(bump(field)).success, expected);
  });
}

test('the builder preserves a string start and expands the default field index', () => {
  const built = diagram('sequence').participant('Desk').participant('Tray').numbering({ start: '002.04', increment: 2 })
    .message('Desk', 'Tray', 'Open').incrementNumbering().incrementNumbering(1).message('Desk', 'Tray', 'Close').build();
  const model = parseModel({
    ...input([start('002.04', 2), message('Open'), bump(0), bump(1), message('Close')]),
    participants: [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }],
  });
  assert.deepEqual(built, model);
});

for (const [eventList, diagnostic] of [
  [[bump(0), message()], ['numbering-context', 'events.0']],
  [[start('2.4'), bump(2), message()], ['numbering-field', 'events.1.field']],
]) {
  test(`${diagnostic[0]} names the offending control on its canonical path`, () => {
    const result = validateModel(input(eventList));
    assert.equal(result.ok, false);
    assert.deepEqual(result.diagnostics.map(row => [row.code, row.path]), [diagnostic]);
  });
}

for (const [name, events, expected, numbering] of [
  ['keeps mixed field separators and advances the last field', [start('3.2;4:5,6', 3), message(), message()], ['3.2;4:5,6', '3.2;4:5,9']],
  ['edits the allocated next count', [start('3:4', 2), message(), bump(1), message()], ['3:4', '3:7']],
  ['raises a scalar count started by the diagram flag', [message(), bump(0), message()], [1, 3], true],
  ['drops leading zeros in the output while keeping the source', [start('003.0000;04'), message(), start('0009'), message()], ['3.0;4', 9]],
  ['retains exact long counters', [start('9007199254740994:7999999999999999999999999999999999999', 2), message(), message()], [
    '9007199254740994:7999999999999999999999999999999999999', '9007199254740994:8000000000000000000000000000000000001',
  ]],
  ['threads field updates through fragments and pages', [
    start('3,4'),
    { type: 'fragment', operator: 'alt', operands: [{ events: [message()] }, { events: [bump(0), message()] }] },
    { type: 'page-break', title: 'Verification' }, message(),
  ], ['3,4', '4,1', '4,2']],
]) {
  test(name, async () => {
    assert.deepEqual(rows(await render(input(events, numbering))).map(row => row.number), expected);
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} shows the reset hierarchical prefix and keeps paused rows plain`, async () => {
    const result = await render(fixture, { renderer });
    assert.deepEqual(rows(result).map(row => row.lines[0]), [
      '2.4:8 Open the delivery batch', '3.1:1 Return the batch receipt',
      'Request an unnumbered inventory note', '3.2:1 Log the replacement receipt',
    ]);
    const svg = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const attributes = Array.from(svg.getElementsByTagName('g')).map(node => node.getAttribute('data-number')).filter(Boolean);
    assert.deepEqual(attributes, ['2.4:8', '3.1:1', '3.2:1']);
  });
}
