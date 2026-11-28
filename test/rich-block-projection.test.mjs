import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, diagram, parseText, renderText, renderTextPage, validate } from '@inkstick/core';

const table = '<#aliceblue,#navy>|=Parcel|=State|\n|Box 17|Loaded|\n|Box 18|Waiting|';
const allBlocks = [
  '= Transfer notes', table, '# Check the seal', '## Scan label', '# Approve the route', '--Report--',
  '|_ Dispatch', '  |_ East bay', '<code>', '  fetch(parcel)', '</code>',
].join('\n');

test('source block captions request Creole while ordinary and escaped markers stay literal', () => {
  const source='title <#aliceblue>|Shipment|Status|\nclass Parcel';
  const compiled=compileText(source);
  assert.equal(compiled.ok,true);
  assert.equal(compiled.input.textFormat,'creole');
  assert.equal(parseText(source).title,'<#aliceblue>|Shipment|Status|');
  assert.equal(parseText('class "Shipment | Status" as Parcel').textFormat,'plain');
});

test('table fallback is a warning with physical source and separate display location', () => {
  const source='title <#mystery>|Note|\nclass Parcel';
  const result=validate(source);
  assert.equal(result.ok,true);
  const [warning]=result.diagnostics;
  assert.equal(warning.severity,'warning');
  assert.equal(warning.code,'rich-table-color-fallback');
  assert.equal(warning.path,'title');
  assert.equal(warning.location.column,source.indexOf('mystery')+1);
  assert.equal(warning.textLocation.column,3);
});

test('Sequence keeps warnings with a valid interaction and its rendered text', async () => {
  const source='header <#mystery>|Parcel|\nCrew -> Desk: Review';
  const check=validate(source);
  assert.equal(check.ok,true);
  assert.equal(check.diagnostics[0].code,'rich-table-color-fallback');
  const rendered=await renderText(source);
  assert.ok(rendered.diagnostics.some(row => row.code==='rich-table-color-fallback'));
  assert.match(rendered.text,/Parcel/);
  assert.match(rendered.text,/Review/);
});

test('overlong table and list forms remain located in canonical and compact validation', () => {
  const wide='|'+'Cell|'.repeat(65);
  const docs=validate({type:'class',textFormat:'creole',title:wide,nodes:[{id:'Parcel',kind:'class'}]});
  assert.equal(docs.ok,false);
  assert.equal(docs.diagnostics[0].code,'rich-text-unsupported');
  assert.equal(docs.diagnostics[0].textLocation.column,1);
  const source='title '+'#'.repeat(129)+' Outlier\nclass Parcel';
  const text=validate(source);
  assert.equal(text.ok,false);
  assert.equal(text.diagnostics[0].code,'text-unsupported');
  assert.equal(text.diagnostics[0].location.column,7);
});

test('terminal output retains printable table, list, tree and rule rows and exact model strings', async () => {
  const model=diagram('sequence',{textFormat:'creole',header:{text:allBlocks}})
    .participant('Loader').participant('Clerk').message('Loader','Clerk','Release');
  const result=await renderText(model);
  for(const caption of ['Transfer notes','Parcel | State','Box 17 | Loaded','1. Check the seal','1. Scan label',
    '2. Approve the route','Report','|_ Dispatch','|_ East bay','fetch(parcel)','Release']){
    assert.ok(result.text.includes(caption),caption);
  }
  assert.equal(result.model.header.text,allBlocks);
  assert.doesNotMatch(result.text,/<#aliceblue|<code>/);
});

test('terminal plain mode preserves block delimiters in non-formatted captions', async () => {
  const model=diagram('class',{header:{text:'|=Parcel|=State|'}}).class('Parcel');
  assert.match((await renderText(model)).text,/\|=Parcel\|=State\|/);
});

test('logical terminal page draws scoped block footers and changes only the selected messages', async () => {
  const model=parseText('title **Dispatch**\nCrew -> Desk: Load parcel\nnewpage Complete\nDesk --> Crew: Receipt recorded');
  const result=await renderTextPage({ ...model, footer: { text:'|=Page|%page% of %lastpage%|' } },2);
  assert.match(result.text,/Page \| 2 of 2/);
  assert.match(result.text,/Receipt recorded/);
  assert.doesNotMatch(result.text,/Load parcel/);
});
