import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, renderPage, renderText, validate } from '@inkstick/core';

const example=await readFile(new URL('../examples/sequence-references.ink',import.meta.url),'utf8');

test('inline compact references retain authored participants and whole captions',()=>{
  const model=parseText('ref over A, B : Sibling flow: Confirm');
  assert.deepEqual(model.participants.map(row=>row.id),['A','B']);
  assert.deepEqual(model.events[0],{type:'reference',over:['A','B'],label:'Sibling flow: Confirm'});
});

test('quoted references preserve a declared alias and stable independent display names',()=>{
  const model=parseText('actor "Warehouse clerk" as A\nref over "A", "Loading desk": Confirm\nparticipant _participant_1\nref over "Loading desk": Again');
  assert.deepEqual(model.participants.map(({id,label,kind})=>[id,label,kind]),[
    ['A','Warehouse clerk','actor'],['_participant_2','Loading desk','participant'],['_participant_1',undefined,'participant'],
  ]);
  assert.deepEqual(model.events.map(event=>event.over),[['A','_participant_2'],['_participant_2']]);
});

test('multiline captions keep blank lines and treat family and page words as display text',()=>{
  const text='ref over A\n\n  class Body  \n  newpage caption\n\nendref';
  const model=parseText(text);
  assert.equal(model.type,'sequence');
  assert.equal(model.events.length,1);
  assert.equal(model.events[0].label,'\nclass Body\nnewpage caption\n');
});

test('unterminated and malformed references have precise physical header errors',()=>{
  for(const [source,column,pattern] of [
    ['ref over A\nCaption\nend',1,/Unclosed ref/],
    ['ref over A,,B: Empty',12,/participant ID/],
    ['ref over A no-label',12,/Unexpected text/],
    ['ref over',9,/participant ID/],
  ]){
    const result=validate(source);
    assert.equal(result.ok,false);
    assert.equal(result.diagnostics[0].location.column,column);
    assert.match(result.diagnostics[0].message,pattern);
  }
});

test('duplicate Lifelines retain native annotation validation and source origin',()=>{
  const result=validate('  ref over A, A: Same lifeline');
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].code,'sequence-annotation-participants');
  assert.deepEqual(result.diagnostics[0].location,{line:1,column:3});
});

test('multiline rich caption diagnostics point to the physical body row',()=>{
  const source='alt Ordered\n  ref over A, B\n    Review the pickup\n    Before <font color>invalid\n  end ref\nend';
  const compiled=compileText(source);
  const label='events.0.operands.0.events.0.label';
  assert.equal(compiled.ok,true);
  assert.deepEqual(compiled.sourceMap[label+'.$display.1'],{line:4,column:5});
  const [issue]=validate(source).diagnostics;
  assert.equal(issue.path,label);
  assert.equal(issue.code,'text-syntax');
  assert.deepEqual(issue.textLocation,{line:2,column:8});
  assert.deepEqual(issue.location,{line:4,column:12});
});

test('reference text remains a passive frame in a selected page',async()=>{
  const model=parseText(example);
  assert.deepEqual(model.events.map(row=>row.type),['reference','message','page-break','reference','message']);
  const page=await renderPage(example,2);
  assert.match(page.svg,/data-sequence-reference="true"/);
  assert.match(page.svg,/>Verify item and route identifier</);
  assert.doesNotMatch(page.svg,/>Record handoff</);
  const text=await renderText(example);
  assert.match(text.text,/Approve the storage bay/);
});

test('explicit empty and escaped inline captions are preserved',()=>{
  const model=parseText('ref over A:\nref over B: First\\nSecond\nref over A\nend ref');
  assert.deepEqual(model.events.map(row=>row.label),['','First\nSecond','']);
});
