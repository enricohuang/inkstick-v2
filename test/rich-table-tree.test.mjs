import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRichDocument, richDocumentPlainText, RichTextError } from '@inkstick/core';

test('table cells retain independent paint, alignment, emphasis and ragged row shapes', () => {
  const source = '<#aliceblue,#navy>|=<#lightgreen>Header|=Other|\n|<r>7|<#yellow>=Literal|\n|one|two|three';
  const table = parseRichDocument(source).blocks[0];
  assert.equal(table.kind,'table');
  assert.equal(table.border,'#000080');
  assert.equal(table.rows[0].background,'#f0f8ff');
  assert.equal(table.rows[0].cells[0].background,'#90ee90');
  assert.deepEqual(table.rows[0].cells[0].runs, [{ text:'Header',style:{ bold:true } }]);
  assert.equal(table.rows[1].cells[0].alignment,'right');
  assert.equal(table.rows[1].cells[1].runs[0].text,'=Literal');
  assert.equal(table.rows[2].cells.length,3);
});

test('only the opening row sets the table border and no style leaks between cells', () => {
  const table=parseRichDocument('<#red,#navy>|<b>Lead|Next|\n<#blue,#black>|Done|<#pink,#green>Part|').blocks[0];
  assert.equal(table.border, '#000080');
  assert.equal(table.rows[1].background, '#0000ff');
  assert.equal(table.rows[0].cells[0].runs[0].style.bold, true);
  assert.deepEqual(table.rows[0].cells[1].runs[0].style, {});
  assert.equal(table.rows[1].cells[1].background, '#ffc0cb');
});

test('raw pipes split before inline links and decoded character references', () => {
  const source='|[[https://example.org Guide|name]]|<U+007C>|';
  assert.equal(richDocumentPlainText(source), '[[https://example.org Guide | name]] | |');
  assert.equal(parseRichDocument('| |').blocks[0].rows[0].cells[0].runs.length, 0);
});

test('unknown row or cell colors use a located white fallback', () => {
  const source='Header\n  <#mystery,#borders>|<#unknown>Part|';
  const parsed=parseRichDocument(source);
  const table=parsed.blocks[1];
  assert.equal(table.border,'#ffffff');
  assert.equal(table.rows[0].background,'#ffffff');
  assert.equal(table.rows[0].cells[0].background,'#ffffff');
  assert.equal(parsed.warnings.length,3);
  assert.deepEqual(parsed.warnings.map(item=>item.offset), ['mystery','#borders','unknown'].map(token => source.indexOf(token)));
  assert.ok(parsed.warnings.every(item=>item.hint.includes('gradients')));
});

test('invalid color envelope remains literal and valid transparent paint is retained', () => {
  assert.equal(parseRichDocument('<#red blue>|Value|').blocks[0].kind, 'paragraph');
  const table=parseRichDocument('<#transparent>|Value|').blocks[0];
  assert.equal(table.rows[0].background,'#00000000');
});

test('tree continuation and branch depth are derived from later sibling rows', () => {
  const source='|_ first\n   |_ child\n     |_ leaf\n   |_ sibling\n|_ second\n   |_ only\n|_ third\n   |_ final';
  const tree=parseRichDocument(source).blocks[0];
  assert.equal(tree.kind,'tree');
  assert.deepEqual(tree.items.map(({ sourceLine, level, continues, branches })=>[sourceLine,level,continues,branches]), [
    [0,1,true,[]],[1,2,true,[1]],[2,3,false,[1,2]],[3,2,false,[1]],
    [4,1,true,[]],[5,2,false,[1]],[6,1,false,[]],[7,2,false,[]],
  ]);
  assert.equal(richDocumentPlainText(source).split('\n')[2],'leaf');
});

test('an indented tree root remains a literal ordinary paragraph', () => {
  const source='Root\n |_ literal\n   |_ also literal';
  const tree=parseRichDocument(source);
  assert.equal(tree.marked,false);
  assert.equal(tree.blocks[0].kind,'paragraph');
  assert.equal(richDocumentPlainText(source),source);
});

test('table width beyond 64 columns returns an exact limit diagnostic', () => {
  const input='Leading\n|'+'row|'.repeat(65);
  assert.throws(() => parseRichDocument(input), error =>
    error instanceof RichTextError && error.unsupported && error.offset===8 && /64/.test(error.message));
});
