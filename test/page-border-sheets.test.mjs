import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileDocumentSet, extractDiagramMetadata, parseDocumentSet, renderDocuments } from '@inkstick/core';

const classPage = names => names.map(name => 'class ' + name).join('\nnewpage\n');
const color = value => 'skinparam diagramBorderColor ' + value;
const width = value => 'skinparam diagramBorderThickness ' + value;
const outlines = documents => documents.map(entry => entry.diagram.pageStyle?.border);

test('Each structural sheet uses the latest value of each global border property', () => {
  const source = [color('red'), width(4), 'class A', 'newpage', width(2), 'class B',
    'newpage', color('blue'), 'class C', 'newpage', 'class D'].join('\n');
  const output = compileDocumentSet(source, { sourceName:'paint.ink' });
  assert.ok(output.ok);
  assert.deepEqual(outlines(output.input.documents), [
    { color:'#ff0000', width:4 }, { color:'#ff0000', width:2 },
    { color:'#0000ff', width:2 }, { color:'#0000ff', width:2 },
  ]);
  assert.deepEqual(output.sourceMap['documents.3.diagram.pageStyle.border.color'], { file:'paint.ink', line:8, column:30 });
  assert.deepEqual(output.sourceMap['documents.3.diagram.pageStyle.border.width'], { file:'paint.ink', line:5, column:34 });
});

test('The next independent source envelope starts with its own border state', () => {
  const source = ['@startuml', width(3), classPage(['One','Two']), '@enduml', '@startuml', 'class Three', '@enduml'].join('\n');
  const model = parseDocumentSet(source);
  assert.deepEqual(outlines(model.documents), [{ width:3 }, { width:3 }, undefined]);
  assert.equal(model.documents[2].sourcePage, undefined);
});

test('Inherited flat and nested include clauses preserve their physical files and columns', () => {
  const source = '!include palette.ink\nclass Item\nnewpage\n!include pen.ink\nclass Receipt\nnewpage\nclass Review';
  const include = ({ target }) => ({ id:target, source:target === 'palette.ink' ? color('navy')
    : 'skinparam diagram {\n  BorderThickness .5\n}' });
  const result = compileDocumentSet(source, { sourceName:'bundle.ink', include });
  assert.ok(result.ok);
  assert.deepEqual(outlines(result.input.documents), [{ color:'#000080' }, { color:'#000080', width:0.5 }, { color:'#000080', width:0.5 }]);
  assert.deepEqual(result.sourceMap['documents.2.diagram.pageStyle.border.color'], {
    file:'palette.ink', line:1, column:30, expansionTrace:[{ file:'bundle.ink', line:1, column:1 }],
  });
  assert.deepEqual(result.sourceMap['documents.2.diagram.pageStyle.border.width'], {
    file:'pen.ink', line:2, column:19, expansionTrace:[{ file:'bundle.ink', line:4, column:1 }],
  });
});

test('Global fallback applies on later sheets while literal Class rows remain owned by their classifier', () => {
  const source = [color('none'), width(3), 'class Item {', '  ' + color('blue'), '}', 'newpage', width('2px'),
    'class Receipt', 'newpage', 'class Review'].join('\n');
  const result = compileDocumentSet(source, { sourceName:'review.ink' });
  assert.ok(result.ok);
  assert.deepEqual(outlines(result.input.documents), [{ color:'#ffffff', width:3 }, { color:'#ffffff' }, { color:'#ffffff' }]);
  assert.deepEqual(result.diagnostics.filter(row=>row.path.endsWith('.width')).map(row=>[row.location.line,row.location.file]), [
    [7,'review.ink'], [7,'review.ink'],
  ]);
  assert.ok(result.input.documents[0].diagram.nodes[0].attributes[0].includes('blue'));
});

test('A later sheet cannot replace a conditional stroke declared on an earlier sheet', () => {
  const source = [color('#?white:black'), 'class Item', 'newpage', color('red'), 'class Receipt'].join('\n');
  const result = compileDocumentSet(source);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(row=>[row.code,row.path,row.location.line]), [['text-unsupported','documents.0.diagram',1]]);
});

test('The runnable structural source renders both styles and captures inherited canonical fields only once per source', async () => {
  const source = await readFile(new URL('../examples/page-border-sheets.ink', import.meta.url),'utf8');
  for (const renderer of ['inkstick','excalidraw']) {
    const results = await renderDocuments(source, { renderer, metadata:true });
    assert.equal(results.length,2);
    const [receipt, release] = results.map(item=>extractDiagramMetadata(item.svg));
    assert.match(results[0].svg, /stroke="#735c55" stroke-width="5"/);
    assert.match(results[1].svg, /stroke="#3d727a" stroke-width="5"/);
    assert.equal(receipt.source,source);
    assert.equal(release.source,source);
    assert.match(receipt.expandedSource,/skinparam diagramBorderThickness 5/);
    assert.doesNotMatch(release.expandedSource,/skinparam diagramBorderThickness 5/);
    assert.deepEqual(release.model.pageStyle.border,{ color:'#3d727a',width:5 });
  }
});

test('Sequence views receive individual outlines and a physical tile clips its structural outline', async () => {
  const sequence = [color('blue'), width(3), 'A -> B : First', 'newpage Review', 'B --> A : Second'].join('\n');
  const parts = await renderDocuments(sequence);
  assert.deepEqual(parts.map(item=>item.page.logical.number),[1,2]);
  for (const item of parts) assert.match(item.svg,/stroke="#0000ff" stroke-width="3"/);
  const structural = [color('blue'), width(3), 'class One', 'newpage', 'page 2x1',
    'skinparam pageMargin 4', 'class Two'].join('\n');
  const tiles = await renderDocuments(structural, { format:'png' });
  assert.equal(tiles.length,3);
  assert.equal(tiles[2].page.margin,4);
  assert.equal(tiles[2].sourceDocument.sourcePage.number,2);
  assert.match(tiles[2].svg,/stroke="#0000ff" stroke-width="3"/);
});
