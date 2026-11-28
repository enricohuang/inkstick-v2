import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, renderPage, renderText, validate } from '@inkstick/core';

const example=await readFile(new URL('../examples/sequence-branches.ink',import.meta.url),'utf8');

test('lowers nested compact conditions into canonical ordered operand events',()=>{
  const model=parseText(example);
  const outer=model.events[1];
  assert.equal(outer.type,'fragment');
  assert.equal(outer.operator,'alt');
  assert.deepEqual(outer.operands.map(row=>row.guard),['Code approved','Retry required','Desk review required']);
  const inner=outer.operands[1].events[0];
  assert.equal(inner.operator,'loop');
  assert.equal(inner.operands[0].guard,'While retries remain');
  assert.deepEqual(inner.operands[0].events.map(e=>[e.from,e.to,e.kind]),[
    ['Locker','Dispatcher','sync'],['Dispatcher','Locker','reply'],
  ]);
});

test('keeps located guards and nested event caption paths inside source envelopes',()=>{
  const built=compileText(example);
  assert.equal(built.ok,true);
  const prefix='events.1.operands.1.events.0';
  assert.deepEqual(built.sourceMap[prefix],{line:7,column:3});
  assert.deepEqual(built.sourceMap[prefix+'.operands.0.guard'],{line:7,column:8});
  const sent=prefix+'.operands.0.events.0';
  assert.equal(built.sourceMap[sent+'.label'].line,8);
  assert.equal(built.sourceMap['events.1.operands.2.guard'].line,11);
});

test('ordinary participant names can coincide with the fragment keywords',()=>{
  const model=parseText('loop -> opt: Work\nopt -> else: Reply\nend -> loop: Done');
  assert.deepEqual(model.events.map(event=>[event.type,event.from,event.to]),[
    ['message','loop','opt'],['message','opt','else'],['message','end','loop'],
  ]);
});

test('multiple regions of a single-operand operator remain passive with located feedback',()=>{
  const source='A -> B\nopt ready\nB --> A\nelse retry\nA -> B\nend';
  const result=validate(source);
  assert.equal(result.ok,true);
  const resultFragment=result.diagram.events[1];
  assert.equal(resultFragment.viewOnly,true);
  assert.deepEqual(resultFragment.operands.map(row=>row.guard),['ready','retry']);
  const warning=result.diagnostics[0];
  assert.equal(warning.code,'fragment-view-only');
  assert.equal(warning.path,'events.1.viewOnly');
  assert.equal(warning.location.line,4);
});

test('unterminated fragments close in stack order with their original physical origins',()=>{
  const result=validate('alt Visible\n  loop Inner\n    A -> B: Load');
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagnostics.map(row=>[row.code,row.path,row.location.line,row.location.column]),[
    ['sequence-implicit-fragment-end','events.0.operands.0.events.0',2,3],
    ['sequence-implicit-fragment-end','events.0',1,1],
  ]);
});

test('stray closing markers and excessive nesting return located syntax errors',()=>{
  for(const keyword of ['else','end']){
    const result=validate('A -> B\n'+keyword);
    assert.equal(result.ok,false);
    assert.equal(result.diagnostics[0].code,'text-syntax');
    assert.equal(result.diagnostics[0].location.line,2);
    assert.match(result.diagnostics[0].message,/requires an open combined fragment/);
  }
  const result=validate('A -> B\n'+'loop Recheck\n'.repeat(21)+'A -> B');
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].location.line,22);
  assert.match(result.diagnostics[0].message,/20 levels/);
});

test('plain and terminal rendering draw compact frames and captions with unchanged role order',async()=>{
  const [graphic,terminal]=await Promise.all([render(example),renderText(example)]);
  assert.match(graphic.svg,/data-sequence-fragment="alt"/);
  assert.match(graphic.svg,/data-sequence-fragment="loop"/);
  for(const text of ['Code approved','Retry required','Send new code','Hold the parcel'])
    assert.ok(terminal.text.includes(text),text);
  assert.deepEqual(terminal.model.events,parseText(example).events);
});

test('a page break inside an operand remains inside the same canonical fragment',async()=>{
  const source='participant A\nparticipant B\nalt Ready\nA -> B: Begin\nnewpage Continue\nB --> A: Receive\nend';
  const model=parseText(source);
  assert.deepEqual(model.events[0].operands[0].events.map(event=>event.type),['message','page-break','message']);
  const second=await renderPage(source,2);
  assert.equal(second.page.logical.title,'Continue');
  assert.match(second.svg,/data-sequence-fragment="alt"/);
  assert.match(second.svg,/>Receive</);
  assert.doesNotMatch(second.svg,/>Begin</);
});
