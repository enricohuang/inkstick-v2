import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { DiagramSchema, FontAliasesSchema, diagram, fontFace, fontFamily, parseRichText, render,
  rendererNames, renderPages, renderSvg, validateModel } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const sample = await readFile(new URL('./fixtures/fonts/sample-catalog.otf',import.meta.url));
const face = fontFace(sample);
const registered = fontFamily([face]);
const marker = fontExportName(face);
const plain = {type:'class',nodes:[{id:'Book',kind:'class'}]};
function view(options={}) {
  return diagram('class',options).class('Book').build();
}
function rows(svg) {
  return Array.from(new DOMParser().parseFromString(svg,'image/svg+xml').getElementsByTagName('text'));
}
function caption(svg, text) {
  return rows(svg).find(row=>row.textContent===text);
}

test('accepts a separate portable alias dictionary', () => {
  const aliases = {Heading:'Catalog Face',Code:'mono',Ordinary:'diagram'};
  assert.deepEqual(FontAliasesSchema.parse(JSON.parse(JSON.stringify(aliases))),aliases);
});

test('requires unique alias spellings independent of case', () => {
  assert.equal(FontAliasesSchema.safeParse({Pack:'mono',pack:'diagram'}).success,false);
});

test('reserves diagram and mono names regardless of case', () => {
  for(const name of ['diagram','DIAGRAM','mono','Mono']) {
    assert.equal(FontAliasesSchema.safeParse({[name]:'diagram'}).success,false);
  }
});

test('limits the number of aliases independently of captured families', () => {
  const aliases = Object.fromEntries(Array.from({length:64},(_,i)=>['Display '+i,'mono']));
  assert.equal(FontAliasesSchema.safeParse(aliases).success,true);
  assert.equal(FontAliasesSchema.safeParse({...aliases,Extra:'diagram'}).success,false);
});

test('requires portable names and alias targets', () => {
  for(const [key,target] of [[' leading','mono'],['Good','<bad>'],['Two\nRows','Font'],['Good','']]) {
    assert.equal(FontAliasesSchema.safeParse({[key]:target}).success,false);
  }
});

test('stores empty alias dictionaries without changing ordinary geometry', async () => {
  const before = await renderSvg(view());
  const model = view({fontAliases:{}});
  assert.deepEqual(model.fontAliases,{});
  assert.equal(await renderSvg(model),before);
});

test('reports an unknown target separately from malformed alias input', () => {
  const result = validateModel({...plain,fontAliases:{Heading:'Unavailable'}});
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].code,'font-alias-target');
  assert.equal(result.diagnostics[0].path,'fontAliases.Heading');
});

test('requires terminal targets even when a chain ends at a valid family', () => {
  const result = validateModel({...plain,fontAliases:{Outer:'Inner',Inner:'mono'}});
  assert.equal(result.ok,false);
  assert.deepEqual(result.diagnostics.map(row=>row.path),['fontAliases.Outer']);
});

test('reports self and cyclic alias references once at every offending entry', () => {
  const result = validateModel({...plain,fontAliases:{Self:'Self',Left:'Right',Right:'Left'}});
  assert.equal(result.ok,false);
  assert.deepEqual(result.diagnostics.map(({path,code})=>[path,code]),[
    ['fontAliases.Self','font-alias-target'],['fontAliases.Left','font-alias-target'],['fontAliases.Right','font-alias-target'],
  ]);
});

test('protects captured families from alias collisions', () => {
  const result = validateModel({...plain,fonts:{Catalog:registered},fontAliases:{catalog:'mono'}});
  assert.equal(result.ok,false);
  assert.deepEqual(result.diagnostics.map(row=>row.code),['font-alias-collision']);
});

test('diagnoses reserved JSON keys before the record parser discards them', () => {
  const aliases = JSON.parse('{"__proto__":"mono"}');
  const result = validateModel({...plain,fontAliases:aliases});
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].path,'fontAliases.__proto__');
  assert.equal(result.diagnostics[0].code,'font-alias-name');
});

test('finds the captured family and alias with independent case variation', async () => {
  const model = view({title:'Ri',titleStyle:{text:{font:'print style'}},
    fonts:{Catalog:registered},fontAliases:{'Print Style':'cAtALoG'}});
  const svg = await renderSvg(model);
  assert.equal(caption(svg,'Ri').getAttribute('font-family'),marker);
  assert.equal(model.fontAliases['Print Style'],'cAtALoG');
});

test('uses the bundled monospaced face through a named alias without supplied resources', async () => {
  const model = view({title:'R107',titleStyle:{text:{font:'Code'}},fontAliases:{Code:'mono'}});
  for(const renderer of rendererNames) {
    const drawing = await render(model,{renderer});
    assert.equal(caption(drawing.svg,'R107').getAttribute('font-family'),'Inkstick Mono');
    assert.doesNotMatch(drawing.svg,/data-inkstick-font-assets/);
  }
});

test('matches each drawing style primary face through the diagram alias', async () => {
  const model = view({title:'R107',titleStyle:{text:{font:'Heading'}},fontAliases:{Heading:'diagram'}});
  assert.equal(caption(await renderSvg(model),'R107').getAttribute('font-family'),'Kalam');
  assert.equal(caption(await renderSvg(model,{renderer:'excalidraw'}),'R107').getAttribute('font-family'),'Inkstick Excalifont');
});

test('lets an explicitly captured family shadow the legacy Monospaced inline alias', async () => {
  const attrs = {textFormat:'creole'};
  const registeredModel = diagram('class',{...attrs,fonts:{Monospaced:registered}})
    .class('Book','<font:Monospaced>Ri</font>').build();
  const builtIn = diagram('class',attrs).class('Book','<font:Monospaced>Ri</font>').build();
  assert.equal(caption(await renderSvg(registeredModel),'Ri').getAttribute('font-family'),marker);
  assert.equal(caption(await renderSvg(builtIn),'Ri').getAttribute('font-family'),'Inkstick Mono');
});

test('lets an explicit alias shadow a legacy bundled family spelling', async () => {
  const data = diagram('class',{textFormat:'creole',fontAliases:{Courier:'diagram'}})
    .class('Book','<font:Courier>Ri</font>').build();
  assert.equal(caption(await renderSvg(data),'Ri').getAttribute('font-family'),'Kalam');
});

test('retains alias precedence inside quoted rich font attributes', async () => {
  const data = diagram('class',{textFormat:'creole',fonts:{Catalog:registered},fontAliases:{'Shelf Display':'Catalog'}})
    .class('Book','<font name="Shelf Display">Ri</font>').build();
  assert.equal(caption(await renderSvg(data),'Ri').getAttribute('font-family'),marker);
});

test('retains explicit alias selection in fresh table-cell formatting contexts', async () => {
  const data = view({textFormat:'creole',fonts:{Catalog:registered},fontAliases:{Courier:'Catalog'},
    title:'|= Shelf |\n| <font:Courier>Ri</font> |'});
  const selected = caption(await renderSvg(data),'Ri');
  assert.equal(selected.getAttribute('font-family'),marker);
  assert.equal(selected.parentNode.getAttribute('data-rich-block'),'table');
});

test('preserves named alias selection through independent Sequence export pages', async () => {
  const model = diagram('sequence',{textFormat:'creole',fonts:{Catalog:registered},fontAliases:{Heading:'Catalog'}})
    .participant('Desk','<font:Heading>Ri</font>').participant('Book')
    .message('Desk','Book','Check').pageBreak('Later').message('Book','Desk','Done').build();
  const views = await renderPages(model);
  assert.equal(views.length,2);
  for (const page of views) assert.equal(caption(page.svg,'Ri').getAttribute('font-family'),marker);
});

test('keeps generic Creole font aliases available when parsing without a captured registry', () => {
  assert.equal(parseRichText('<font:Courier>Review</font>').runs[0].style.font,'mono');
  assert.equal(DiagramSchema.parse({...plain,fontAliases:{New:'mono'}}).fontAliases.New,'mono');
});
