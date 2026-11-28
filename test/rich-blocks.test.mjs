import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRichDocument, richDocumentPlainText, RichTextError } from '@inkstick/core';

test('preserves logical source rows and inline style across headings, lists and rules', () => {
  const source = '<color:navy>Before\n=First\n== Second\n# One\n## Inner\n# Two\n--Rule--\nAfter</color>';
  const { marked, blocks } = parseRichDocument(source);
  assert.equal(marked, true);
  assert.deepEqual(blocks.map(block => block.kind), ['paragraph','heading','heading','list','rule','paragraph']);
  assert.equal(blocks[1].sourceLine, 1);
  assert.equal(blocks[2].level, 2);
  assert.equal(blocks[3].items[1].sourceLine, 4);
  assert.deepEqual(blocks[4].runs, [{ text:'Rule',style:{color:'#000080'} }]);
  assert.deepEqual(blocks.at(-1).runs, [{ text:'After',style:{color:'#000080'} }]);
});

test('retains counters across paragraphs and restarts deeper levels after returning', () => {
  const source = '# First\n## Initial\n## Next\n# Second\n\nReview\n# Third\n## New';
  const lists = parseRichDocument(source).blocks.filter(block => block.kind === 'list');
  assert.deepEqual(lists.map(block => block.items.map(item => [item.level,item.number])), [
    [[1,1],[2,1],[2,2],[1,2]], [[1,3],[2,1]],
  ]);
});

test('paired bold text remains inline, and spaced prefixes start nested bullets', () => {
  const simple = parseRichDocument('**bold** and ordinary\n*\n~* literal');
  assert.deepEqual(simple.blocks.map(block => block.kind), ['paragraph']);
  const nested = parseRichDocument('** **Nested** item\n*** Deep').blocks[0];
  assert.deepEqual(nested.items.map(item => [item.level,item.number]), [[2,undefined],[3,undefined]]);
  assert.deepEqual(nested.items[0].runs[0], { text:'Nested',style:{bold:true} });
});

test('recognizes all four paired horizontal rules and preserves three-dot text', () => {
  const parsed = parseRichDocument('--Receipt--\n==Double==\n____\n..Dotted..\n...');
  assert.deepEqual(parsed.blocks.map(block => [block.kind,block.style]), [
    ['rule','solid'],['rule','double'],['rule','strong'],['rule','dotted'],['paragraph',undefined],
  ]);
  assert.deepEqual(parsed.blocks[2].runs, []);
});

test('code fences preserve indentation, literal syntax and open formatting scope', () => {
  const source = '<color:red>Before\n<code>\n  if (ready) <b>Pass</b>\n\t**raw** <U+221E>\n</code>\nAfter</color>';
  const [before,code,after] = parseRichDocument(source).blocks;
  assert.equal(code.sourceLine, 1);
  assert.deepEqual(code.lines, ['  if (ready) <b>Pass</b>','\t**raw** <U+221E>']);
  assert.equal(code.style.font,'mono');
  assert.equal(code.style.color,'#ff0000');
  assert.deepEqual(after.runs[0].style, before.runs[0].style);
  assert.match(richDocumentPlainText(source), /\*\*raw\*\* <U\+221E>/);
});

test('an unclosed fence owns the remaining rows and an inline tag stays a paragraph', () => {
  assert.deepEqual(parseRichDocument('<code>\nOne\nTwo').blocks[0].lines, ['One','Two']);
  assert.equal(parseRichDocument('Before <code>**literal**</code>').blocks[0].kind,'paragraph');
  assert.equal(richDocumentPlainText('= Shipment\n# Open\n--Closed--'), 'Shipment\nOpen\nClosed');
});

test('reports nested marker work limit at its original logical offset', () => {
  assert.throws(() => parseRichDocument('Before\n' + '#'.repeat(129) + ' Deep'), error =>
    error instanceof RichTextError && error.unsupported && error.offset===7 && /128/.test(error.hint));
});

test('translates inline errors inside a block to the caption offset', () => {
  assert.throws(() => parseRichDocument('Heading\n# Before <font color>Broken'), error =>
    error instanceof RichTextError && !error.unsupported && error.offset===17);
});
