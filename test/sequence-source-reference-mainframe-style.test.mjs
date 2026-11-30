import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence-reference-mainframe-style-source.ink', import.meta.url), 'utf8');
const scoped = (role, fields) => '<style>\nsequenceDiagram {\n' + role + ' {\n' + fields + '\n}\n}\n</style>\n';
const conversation = 'participant Desk\nparticipant Locker\nref over Desk, Locker: Receipt\nDesk -> Locker: Verify';

test('compact Reference and Mainframe styles route into distinct painted parts', async () => {
  const model = parseText(source);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(model, { renderer });
    assert.equal(layout.mainframe.rows[0].appearance.size, 23);
    assert.equal(layout.mainframe.rows[0].appearance.style.color, '#006400');
    const [reference] = layout.references;
    assert.equal(reference.style.cornerRadius, 10);
    assert.equal(reference.style.background, 'lightblue');
    assert.equal(reference.headerStyle.inherit, false);
    assert.equal(reference.headingRows[0].appearance.style.color, '#008080');
    assert.equal(reference.captionRows[0].appearance.style.color, '#800080');
  }
});

test('reference shadow validation follows an actual covered frame and winning source order', () => {
  const invalid = scoped('reference', 'Shadowing 3.4.5');
  const active = compileText(invalid + conversation);
  assert.equal(active.ok, false);
  assert.deepEqual(active.diagnostics.map(row => [row.code, row.location.line, row.location.column]),
    [['text-syntax', 4, 1]]);
  const inactive = compileText(invalid + 'Desk -> Locker: Verify');
  assert.equal(inactive.ok, true);
  assert.deepEqual(inactive.diagnostics.map(row => row.code), ['text-style-noop']);
});

test('a ReferenceHeader geometric no-op leaves the valid caption style in place', () => {
  const statement = scoped('referenceHeader', 'RoundCorner 15\nFontSize 22') + conversation;
  const result = compileText(statement);
  assert.ok(result.ok);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line]), [['text-style-noop', 4]]);
  assert.deepEqual(result.input.styleRules.map(({ selector, style }) => [selector.target, style.text.size]),
    [['reference-header', 22]]);
});
