import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, rendererNames, validate, validateModel } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/sequence-autonumber-scientific.ink', import.meta.url), 'utf8');
const message = { type: 'message', from: 'Desk', to: 'Review', label: 'Confirm measurement' };
const input = (format, start = 4) => ({
  version: 1, type: 'sequence', participants: [{ id: 'Desk' }, { id: 'Review' }],
  events: [{ type: 'numbering', action: 'start', start, format }, message],
});

for (const [format, value, expected] of [
  ['0.00E0', 12345, '1.23E4'], ['0.00E000', 812, '8.12E002'], ['00.0E0', 3, '30.0E-1'],
  ['##0.##E0', 12345678, '12.346E6'], ['#000.000##E0', 12, '12.0000E0'], ['##0.000E00', 0, '0.000E00'],
  ['0.0E0', 12499, '1.2E4'], ['0.0E0', 1250, '1.2E3'], ['0.0E0', 1350, '1.4E3'], ['0.0E0', 1251, '1.3E3'],
  ['0.000E0', 99995, '1.000E5'], ['##0.##E0', 999999, '1E6'], ['.00E0', 2, '.20E1'],
  ['0.##E0', 7, '7E0'], ['0.E0', 7, '7.E0'], ["'Sample '0.0E0' units'", 842, 'Sample 8.4E2 units'],
  ['0.000E00', '123450000000000000000000000000000000', '1.234E35'], ['0.0E00 %', 23, '2.3E03 %'],
]) {
  test(`formats ${value} as ${expected} with ${format}`, async () => {
    const drawing = await render(input(format, value));
    assert.deepEqual([drawing.layout.rows[0].number, drawing.layout.rows[0].numberLabel], [value, expected]);
  });
}

for (const format of ['0.0E', '0.0E#', '0.0E+00', '0.0E0E0']) {
  test(`rejects malformed exponent ${format} with model and source locations`, () => {
    const json = validateModel(input(format));
    assert.equal(json.ok, false);
    assert.deepEqual(json.diagnostics.map(row => [row.code, row.path]), [['numbering-format', 'events.0.format']]);
    const source = validate(`  autonumber "${format}"\nDesk -> Review`);
    assert.equal(source.ok, false);
    assert.deepEqual(source.diagnostics.map(row => [row.code, row.location.line, row.location.column]), [['text-syntax', 1, 14]]);
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} renders the scientific numbering fixture with exact counts`, async () => {
    const result = await render(fixture, { renderer });
    const rows = result.layout.rows.filter(row => row.event.type === 'message');
    assert.deepEqual(rows.map(row => row.numberLabel), ['1.2E04', '1.3E04', '1.00E6', '12.00E6']);
    assert.deepEqual(rows.map(row => row.number), [12450, 12550, 999950, 12000006]);
  });
}
