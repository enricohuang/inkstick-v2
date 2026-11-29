import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, SequenceNumberingSchema, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/sequence-numbering-formats.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }];
const input = events => ({ version: 1, type: 'sequence', participants, events });
const start = (start, format) => ({ type: 'numbering', action: 'start', start, format });
const message = { type: 'message', from: 'Desk', to: 'Tray', label: 'Confirm parcel' };
const stop = { type: 'numbering', action: 'stop' };
const resume = (format) => ({ type: 'numbering', action: 'resume', ...(format !== undefined && { format }) });
const messages = result => result.layout.rows.filter(row => row.event.type === 'message');

for (const [count, pattern, expected] of [
  [3, '[00000]', '[00003]'],
  [12345678, '#,##0.00', '12,345,678.00'],
  [123456789, '##,###,####', '1,2345,6789'],
  [7, '000.##', '007'],
  [7, '000.', '007.'],
  [0, '###', '0'],
  [0, '.###', '.0'],
  [3, "'Lot #, '000' o''clock'", "Lot #, 003 o'clock"],
  [7, '0.00 %', '700.00 %'],
  [17, '‰#,##0', '‰17,000'],
  [2, "0' %‰'", '2 %‰'],
  [2, 'Receipt ', 'Receipt 2'],
  [10, '0;[0]', '10'],
  ['999999999999999999999999999999', 'Ticket [0000]', 'Ticket [999999999999999999999999999999]'],
  ['3.04', '[0000]', '3.4'],
]) {
  test(`${pattern} formats the count ${count} without changing its numeric value`, async () => {
    const [row] = messages(await render(input([start(count, pattern), message])));
    const canonical = count === '3.04' ? '3.4' : count;
    assert.deepEqual([row.number, row.numberLabel, row.lines.join(' ')], [canonical, expected, expected + ' Confirm parcel']);
  });
}

for (const pattern of ['0#', "'Receipt 00", '0%%', '0;[0];0', '0.0.0', '0,,0']) {
  test(`an invalid format reports the canonical field for ${pattern}`, () => {
    const result = validateModel(input([start(7, pattern), message]));
    assert.equal(result.ok, false);
    const [diagnostic] = result.diagnostics;
    assert.deepEqual([diagnostic.code, diagnostic.path], ['numbering-format', 'events.0.format']);
    assert.ok(diagnostic.hint);
  });
}

test('the builder preserves the format through stop and a resume with no replacement', async () => {
  const built = diagram('sequence').participant('Desk').participant('Tray').numbering({ start: 7, format: '[00]' })
    .message('Desk', 'Tray', message.label).stopNumbering().message('Desk', 'Tray', message.label)
    .resumeNumbering().message('Desk', 'Tray', message.label).resumeNumbering({ format: '(000)' })
    .message('Desk', 'Tray', message.label).numbering({ start: 3 })
    .message('Desk', 'Tray', message.label).build();
  assert.deepEqual(built, parseModel(input([start(7, '[00]'), message, stop, message,
    resume(), message, resume('(000)'), message, { type: 'numbering', action: 'start', start: 3 }, message])));
  assert.deepEqual(messages(await render(built)).map(row => row.numberLabel), ['[07]', undefined, '[08]', '(009)', '3']);
  assert.equal(SequenceNumberingSchema.safeParse({ ...stop, format: '[00]' }).success, false);
});

for (const renderer of rendererNames) {
  test(`${renderer} shows the fixed and resumed fixture prefixes`, async () => {
    const result = await render(fixture, { renderer });
    assert.deepEqual(messages(result).map(row => row.numberLabel), ['Ticket #20,814', undefined, '[R020816]']);
    assert.match(result.svg, /data-number="Ticket #20,814"/);
    assert.match(result.svg, /data-number="\[R020816\]"/);
  });
}
