import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, richPlainText, validate } from '@inkstick/core';

const fixture=await readFile(new URL('../examples/sequence-groups-source.ink',import.meta.url),'utf8');
const message='Desk -> Tray : Open receipt';
const close='Tray --> Desk : Finish receipt';
const source=(...rows)=>rows.join('\n');
const grouped=header=>source(header,message,'end');
const head=result=>result.input.events[0];

for(const [line,expected] of [
  ['group Handoff',['Handoff',undefined,undefined]],
  ['GROUP Handoff [Batch]',['Handoff','Batch','bracketed']],
  ['group',['group',undefined,undefined]],
  ['group [Batch]',['','Batch','bracketed']],
  ['group Handoff []',['Handoff','','bracketed']],
  ['group Handoff [Batch',['Handoff [Batch',undefined,undefined]],
  ['group Handoff [Batch] literal',['Handoff [Batch] literal',undefined,undefined]],
  ['group Handoff [Batch] [Run]',['Handoff','Batch] [Run','bracketed']],
  ['group "Handoff record" [Batch]',['"Handoff record"','Batch','bracketed']],
  ['group Handoff [  Batch  ]',['Handoff','  Batch  ','bracketed']],
  ['group [[https://example.org/receipts Pinned]] [Batch]',['[[https://example.org/receipts Pinned]]','Batch','bracketed']],
  ['group Audit [[[https://example.org/receipts Pinned]]]',['Audit','[[https://example.org/receipts Pinned]]','bracketed']],
]) {
  test(`group heading ${line} retains the two authored fields`,()=>{
    const result=compileText(grouped(line));
    assert.ok(result.ok);
    const {label,secondaryLabel,secondaryLabelNotation}=head(result);
    assert.deepEqual([label,secondaryLabel,secondaryLabelNotation],expected);
  });
}

test('a group retains both source columns independently',()=>{
  const line='   group  Handoff   [Batch]';
  const result=compileText(grouped(line),{sourceName:'groups.ink'});
  const expect=(key,column)=>assert.deepEqual(result.sourceMap['events.0.'+key],{line:1,column,file:'groups.ink'});
  expect('label',line.indexOf('Handoff')+1);
  expect('secondaryLabel',line.indexOf('Batch')+1);
  expect('secondaryLabelNotation',line.indexOf('[')+1);
});

test('display rows for an expanded group heading point to their physical source',()=>{
  const body=String.raw`  group Audit\nRecord [Batch\nReceipt]`;
  const input=source('!procedure $review()',body,message,'  end','!endprocedure','$review()');
  const result=compileText(input,{sourceName:'groups.ink'});
  assert.ok(result.ok);
  const located=result.sourceMap['events.0.secondaryLabel.$display.1'];
  assert.equal(located.line,2);
  assert.equal(located.column,body.indexOf('Receipt')+1);
  assert.deepEqual(located.displayOrigins[0].location.expansionTrace,[{line:6,column:1,file:'groups.ink'}]);
});

test('group inside a combined fragment keeps the opened operand path',()=>{
  const result=compileText(source('alt Available','group Handoff',message,'end','else Delayed',close,'end'));
  assert.ok(result.ok);
  assert.equal(result.input.events[0].operands[0].events[0].type,'group');
  assert.equal(result.input.events[0].operands[1].events[0].type,'message');
  assert.deepEqual(result.sourceMap['events.0.operands.0.events.0.label'],{line:2,column:7});
});

test('a group can contain its own combined fragment',()=>{
  const result=compileText(source('group Handoff','alt Available',message,'else Delayed',close,'end','end'));
  assert.ok(result.ok);
  const group=head(result);
  assert.equal(group.events[0].type,'fragment');
  assert.equal(group.events[0].operands.length,2);
});

test('a group word used on a message endpoint is resolved as a participant',()=>{
  const result=compileText(source('participant group','group -> Tray : Open','Tray -> group : Close'));
  assert.ok(result.ok);
  assert.deepEqual(result.input.events.map(({type,from,to})=>[type,from,to]),[
    ['message','group','Tray'],['message','Tray','group'],
  ]);
});

test('end group closes only the innermost visible group',()=>{
  const result=compileText(source('group Outer','group Inner',message,'end group',close,'end'));
  assert.ok(result.ok);
  assert.deepEqual(head(result).events.map(row=>row.type),['group','message']);
});

test('an implicit group end keeps its original opener location',()=>{
  const result=validate(source('  group Handoff',message));
  assert.ok(result.ok);
  const row=result.diagnostics.find(item=>item.code==='sequence-implicit-group-end');
  assert.deepEqual(row.location,{line:1,column:3});
  assert.equal(row.path,'events.0');
});

test('a group keeps a pending creation and an open call in authored order',()=>{
  const input=source('group Handoff','create actor Tray','end','Desk -> Tray++ : Check','group Confirm','end','return Complete');
  const model=parseSequenceText(input);
  assert.equal(model.events[1].kind,'sync');
  assert.equal(model.events[1].lifecycle,'create');
  assert.equal(model.events[2].type,'activate');
  assert.equal(model.events[4].kind,'reply');
  assert.equal(model.events[5].type,'deactivate');
  assert.equal(model.executionOrder,undefined);
});

test('source runtime locale reaches numbering started inside a group',async()=>{
  const input=source('group Handoff','autonumber 17 "¤¤ 000"',message,'end',close);
  const model=parseSequenceText(input,{runtime:{locale:'de-DE'}});
  const result=await render(model);
  assert.deepEqual(result.layout.rows.map(row=>row.numberLabel),['EUR 017','EUR 018']);
});

for(const renderer of rendererNames){
  test(`${renderer} renders the documented nested groups through the canonical model`,async()=>{
    const model=parseSequenceText(fixture);
    const options={renderer,metadata:false};
    const drawing=await render(fixture,options);
    assert.equal(drawing.svg,(await render(model,options)).svg);
    assert.deepEqual(drawing.layout.frames.map(frame=>frame.labelLines.map(richPlainText)),[['[Receipt checks]'],['[Signed copy]']]);
    assert.deepEqual(drawing.layout.rows.map(row=>row.number),[12,13,14]);
  });
}
