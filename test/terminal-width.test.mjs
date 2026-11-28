import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maxTerminalCells, maxTerminalColumns, maxTerminalRows, terminalWidth } from '../dist/index.js';
import { terminalCaption, terminalGraphemes } from '../dist/render/terminal-width.js';

test('measures plain and empty text in terminal columns', () => {
  assert.equal(terminalWidth(''), 0);
  assert.equal(terminalWidth('Depot 12'), 8);
});

test('treats wide and fullwidth Unicode characters as two columns', () => {
  assert.equal(terminalWidth('貨物ＡＢ'), 8);
  assert.equal(terminalWidth(String.fromCodePoint(0x30000)), 2);
  assert.equal(terminalWidth(String.fromCodePoint(0x3fffe)), 1);
});

test('resolves ambiguous Greek, box drawing and symbols as narrow', () => {
  assert.equal(terminalWidth('Ω├·'), 3);
});

test('groups combining marks and excludes isolated non-spacing characters', () => {
  assert.equal(terminalWidth('e\u0301\u0327'), 1);
  assert.equal(terminalWidth('\u0301\u200d\ufe0f'), 0);
});

test('reserves one two-column span for emoji, flags and keycaps', () => {
  assert.deepEqual([...terminalGraphemes('👩‍💻🇬🇧1️⃣')], [
    { text: '👩‍💻', width: 2 }, { text: '🇬🇧', width: 2 }, { text: '1️⃣', width: 2 },
  ]);
  assert.equal(terminalWidth('✈✈️'), 3);
});

test('replaces command controls and expands tabs before caption placement', () => {
  const caption = terminalCaption('A\tB\u001b[31m\u009b\u007f\r\nC');
  assert.equal(caption, 'A    B�[31m��\r\nC');
  assert.equal(terminalWidth(caption.split('\r\n')[0]), 13);
});

test('retains shipped terminal work limits', () => {
  assert.deepEqual([maxTerminalColumns, maxTerminalRows, maxTerminalCells], [4096, 20_000, 4_000_000]);
});
