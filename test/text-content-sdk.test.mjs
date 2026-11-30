import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, parseRichDocument, render, textContentPlainText } from '@inkstick/core';

test('caption inspection keeps raw strings and whitespace literal', () => {
  for (const caption of ['', '  ~~<b>literal</b>\n', '确认\t收据'])
    assert.equal(textContentPlainText(caption), caption);
});

test('rich block, inline and styled captions supply their stored plain text', () => {
  const block = parseRichDocument('**inspect**').blocks[0];
  const row = { block, index: 0, widthLimit: 300, sourceLine: 1, plainText: 'inspect' };
  assert.equal(textContentPlainText(row), 'inspect');
  assert.equal(textContentPlainText({ kind: 'rich-inline', runs: block.runs, sourceLine: 1, plainText: '' }), '');
  assert.equal(textContentPlainText({
    kind: 'styled-text', content: row, style: { size: 20 }, sourceLine: 1, plainText: 'Inspect receipt',
  }), 'Inspect receipt');
});

test('both layout backends expose the same measured caption text for SDK inspection', async () => {
  const model = diagram('class').class('Receipt', 'Signed parcel receipt').build();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(model, { renderer });
    assert.equal(layout.nodes[0].header.map(row => textContentPlainText(row.text)).join('\n'), 'Signed parcel receipt');
  }
});
