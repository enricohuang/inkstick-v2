import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileDocumentSet, compileText, compileTextAsync, extractDiagramMetadata, fontFace, fontFamily,
  parseText, renderSvg, rendererNames, validate, validateDocumentSet, validateModel } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const cff = await readFile(new URL('./fixtures/fonts/sample-catalog.otf',import.meta.url));
const snapshot = fontFamily([cff],{license:'Local font sample.'});
const fonts = {Catalog:snapshot};
const face = fontExportName(fontFace(cff));
const source = (text, id='Book') => 'class "'+text+'" as '+id;
const font = (name, label='Ri') => '<font:'+name+'>'+label+'</font>';
const byText = (svg,value) => Array.from(new DOMParser().parseFromString(svg,'image/svg+xml').getElementsByTagName('text'))
  .find(node=>node.textContent===value)?.getAttribute('font-family');

test('captures supplied faces in canonical JSON when compiling text', () => {
  const compiled = compileText(source(font('Catalog')),{fonts});
  assert.equal(compiled.ok,true);
  assert.deepEqual(compiled.input.fonts,fonts);
  assert.equal(compiled.input.fontAliases,undefined);
  assert.deepEqual(compiled.diagnostics,[]);
});

test('uses source snapshots in both drawing styles and recovers their canonical bytes', async () => {
  const input = source(font('catalog'));
  for (const renderer of rendererNames) {
    const svg = await renderSvg(input,{renderer,metadata:true,preprocess:{fonts}});
    assert.equal(byText(svg,'Ri'),face);
    assert.deepEqual(extractDiagramMetadata(svg).model.fonts,fonts);
    assert.equal(extractDiagramMetadata(svg).source,input);
  }
});

test('stores a portable fallback with the physical location of an inline source tag', () => {
  const input = source(font('Catalogue Display'));
  const result = validate(input,{sourceName:'review.ink'});
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagram.fontAliases,{'Catalogue Display':'diagram'});
  assert.equal(result.diagram.nodes[0].label,font('Catalogue Display'));
  assert.equal(result.diagnostics[0].code,'font-fallback');
  assert.deepEqual(result.diagnostics[0].location,{file:'review.ink',line:1,column:8});
});

test('warns once for repeated case-folded names in a single caption', () => {
  const result = validate(source(font('Catalogue')+' '+font('catalogue')));
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagram.fontAliases,{Catalogue:'diagram'});
  assert.equal(result.diagnostics.filter(row=>row.code==='font-fallback').length,1);
});

test('keeps separate warnings for separate authored captions', () => {
  const result = validate(source(font('Catalogue'),'First')+'\n'+source(font('catalogue'),'Second'));
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagram.fontAliases,{Catalogue:'diagram'});
  assert.deepEqual(result.diagnostics.filter(row=>row.code==='font-fallback').map(row=>row.location.line),[1,2]);
});

test('keeps the existing bundled monospace and primary source shorthands', async () => {
  const result = validate(source(font('Monospaced','Code')+' '+font('Kalam','Default')));
  assert.equal(result.ok,true);
  assert.equal(result.diagram.fontAliases,undefined);
  assert.deepEqual(result.diagnostics,[]);
  const svg = await renderSvg(result.diagram);
  assert.equal(byText(svg,'Code'),'Inkstick Mono');
  assert.equal(byText(svg,'Default'),'Kalam');
});

test('prefers an explicitly supplied snapshot with a legacy family spelling', async () => {
  const input = source(font('Monospaced'));
  const svg = await renderSvg(input,{preprocess:{fonts:{Monospaced:snapshot}}});
  assert.equal(byText(svg,'Ri'),face);
});

test('accepts named family attributes and captures unknown quoted names verbatim', () => {
  const label = "<font name='Shelf Display'>Ri</font>";
  const result = validate(source(label));
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagram.fontAliases,{'Shelf Display':'diagram'});
  assert.equal(result.diagram.nodes[0].label,label);
  assert.equal(result.diagnostics[0].location.column,8);
});

test('finds font references in rich table cells with their own rows and offsets', () => {
  const row = '| '+font('Unknown Cell')+' |';
  const result = validate('title\n|= Slot |\n'+row+'\nend title\nclass Book',{sourceName:'table.ink'});
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagram.fontAliases,{'Unknown Cell':'diagram'});
  const diagnostic = result.diagnostics.find(row=>row.code==='font-fallback');
  assert.equal(diagnostic.path,'title');
  assert.equal(diagnostic.location.line,3);
  assert.equal(diagnostic.location.column,3);
});

test('keeps fenced code literal and independent of neighboring source fonts', () => {
  const result = validate('title\n<code>\n'+font('Printed Example')+'\n</code>\nend title\nclass Book');
  assert.equal(result.ok,true);
  assert.equal(result.diagram.fontAliases,undefined);
  assert.deepEqual(result.diagnostics,[]);
});

test('keeps escaped inline font markup literal in a caption', () => {
  const result = validate(source('~'+font('Printed Example')));
  assert.equal(result.ok,true);
  assert.equal(result.diagram.fontAliases,undefined);
  assert.deepEqual(result.diagnostics,[]);
});

test('locates a late font tag in a multiline title', () => {
  const result = validate('title\nOrdinary line\nBefore '+font('Other')+'\nend title\nclass Book');
  const mark = result.diagnostics.find(row=>row.code==='font-fallback');
  assert.equal(result.ok,true);
  assert.equal(mark.location.line,3);
  assert.equal(mark.location.column,8);
});

test('distinguishes malformed font attribute markup from a fallback warning', () => {
  const result = validate(source('<font name>Ri</font>'));
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].code,'text-syntax');
  assert.equal(result.diagnostics[0].location.column,8);
});

test('rejects a reserved source font identifier without silently dropping an alias', () => {
  const result = validate(source(font('__proto__')));
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].code,'text-unsupported');
});

test('refuses a source with over 64 distinct unbound family names', () => {
  const input = Array.from({length:65},(_,i)=>source(font('Typeface '+i),'Class'+i)).join('\n');
  const result = compileText(input);
  assert.equal(result.ok,false);
  assert.ok(result.diagnostics.some(row=>row.code==='text-unsupported'&&row.path==='fontAliases'));
});

test('captures the same explicit font across a synchronous included body', () => {
  const included = source(font('Catalog'));
  const model = parseText('!include sample.ink',{fonts,include:()=>({id:'sample.ink',source:included})});
  assert.deepEqual(model.fonts,fonts);
  assert.equal(model.nodes[0].label,font('Catalog'));
});

test('carries captured fonts through an asynchronous source resolver', async () => {
  const compiled = await compileTextAsync('!include sample.ink',{fonts,include:async()=>({id:'sample.ink',source:source(font('Catalog'))})});
  assert.equal(compiled.ok,true);
  assert.deepEqual(compiled.input.fonts,fonts);
  assert.equal(compiled.input.fontAliases,undefined);
});

test('retains supplied families in independent authored document envelopes', () => {
  const packet = '@startuml(id=BOOK)\n'+source(font('Catalog'))+'\n@enduml\n@startuml(id=INDEX)\nclass Index\n@enduml';
  const result = compileDocumentSet(packet,{fonts});
  assert.equal(result.ok,true);
  assert.deepEqual(result.input.documents.map(row=>row.diagram.fonts),[fonts,fonts]);
  assert.deepEqual(result.input.documents.map(row=>row.sourceId),['BOOK','INDEX']);
});

test('locates packet font fallback warnings in the owning document paths', () => {
  const packet = '@startuml\nclass Book\n@enduml\n@startuml\n'+source(font('Other'),'Index')+'\n@enduml';
  const result = validateDocumentSet(packet,{sourceName:'packet.ink'});
  assert.equal(result.ok,true);
  assert.deepEqual(result.documentSet.documents[1].diagram.fontAliases,{Other:'diagram'});
  const mark = result.diagnostics.find(row=>row.code==='font-fallback');
  assert.equal(mark.path,'documents.1.diagram.nodes.0.label');
  assert.equal(mark.location.line,5);
  assert.equal(mark.location.column,8);
});

test('maps expanded font fallback locations back through a source configuration', () => {
  const input = source('<font:$typeface>Ri</font>');
  const result = validate(input,{sourceName:'config.ink',configurations:[{id:'setup.cfg',source:'!$typeface="Shelf Display"'}]});
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagram.fontAliases,{'Shelf Display':'diagram'});
  const mark = result.diagnostics.find(row=>row.code==='font-fallback');
  assert.equal(mark.location.file,'config.ink');
  assert.equal(mark.location.line,1);
  assert.equal(mark.location.column,8);
});

test('reports unbound canonical text styles with a semantic font diagnostic', () => {
  const result = validateModel({type:'class',nodes:[{id:'Book',kind:'class'}],title:'Review',
    titleStyle:{text:{font:'Unavailable'}}});
  assert.equal(result.ok,false);
  assert.deepEqual(result.diagnostics.map(({code,path})=>[code,path]),[['font-unregistered','titleStyle.text.font']]);
});

test('checks canonical inline references in Creole with known font paths', () => {
  const result = validateModel({type:'class',textFormat:'creole',nodes:[{id:'Book',kind:'class',label:font('Unavailable')}]});
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].code,'rich-text-unsupported');
  assert.equal(result.diagnostics[0].path,'nodes.0.label');
});

test('leaves plain canonical captions literal', () => {
  const result = validateModel({type:'class',textFormat:'plain',nodes:[{id:'Book',kind:'class',label:font('Unavailable')}]});
  assert.equal(result.ok,true);
  assert.equal(result.diagram.fontAliases,undefined);
});

test('omits the font registry for an empty source capture', () => {
  const result = compileText('class Book',{fonts:{}});
  assert.equal(result.ok,true);
  assert.equal(result.input.fonts,undefined);
});
