import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, parseModel, render, rendererNames, renderPageFromResult, SequenceSchema, sequenceXmiNamespace, validateModel, xmiIdentity } from '@inkstick/core';

const fixture=JSON.parse(await readFile(new URL('../examples/sequence-groups.json',import.meta.url),'utf8'));
const participants=[{id:'Desk',label:'Desk'},{id:'Tray',label:'Tray'}];
const input=(events,settings={})=>({version:1,type:'sequence',participants,events,...settings});
const group=(label,events=[])=>({type:'group',label,events});
const message=(label='Check',extra={})=>({type:'message',from:'Desk',to:'Tray',label,...extra});
const start=start=>({type:'numbering',action:'start',start});
const messages=outcome=>outcome.layout.rows.filter(row=>row.event.type==='message');

for (const [candidate,valid] of [
  [group('Receipt'),true],[group('',[message()]),true],[{type:'group',events:[]},false],
  [{...group('One'),operator:'alt'},false],[{type:'group',label:'Receipt',events:'No'},false],
]) {
  test(`the canonical group shape preserves its ordered body for ${JSON.stringify(candidate)}`,()=>{
    assert.equal(SequenceSchema.safeParse(input([candidate])).success,valid);
  });
}

test('builder groups use the same recursive shape as canonical JSON',()=>{
  const model=diagram('sequence').participant('Desk').participant('Tray')
    .group('Bundle',body=>body.message('Desk','Tray','Check').group('Review',inner=>inner.numbering({start:9})))
    .message('Desk','Tray','Close').build();
  assert.deepEqual(model,parseModel(input([group('Bundle',[message(),group('Review',[start(9)])]),message('Close')])));
});

for (const renderer of rendererNames) {
  test(`${renderer} lays out an ordered group with the pending frame and rows`,async()=>{
    const result=await render(input([message('Before'),group('Receipt',[message('During')]),message('After')]),{renderer});
    assert.deepEqual(messages(result).map(row=>row.y),[150,304,430]);
    const frame=result.layout.frames[0];
    assert.deepEqual([frame.operator,frame.y,frame.height,frame.headerLines],['group',222,166,['Receipt']]);
  });

  test(`${renderer} paints both nested frame headings and keeps the counter in authored order`,async()=>{
    const result=await render(fixture,{renderer});
    assert.deepEqual(messages(result).map(row=>row.number),[7,8,9]);
    assert.deepEqual(result.layout.frames.map(frame=>frame.headerLines),[['Recorded handoff'],['Receipt audit']]);
    assert.equal([...result.svg.matchAll(/data-sequence-fragment="group"/g)].length,2);
  });

  test(`${renderer} keeps a group readable on both logical pages`,async()=>{
    const value=input([group('Receipt',[start(3),message('First sheet'),{type:'page-break',title:'Next'},message('Next sheet')])]);
    const result=await render(value,{renderer});
    assert.equal(result.pageExports.logicalCount,2);
    const page=renderPageFromResult(result,2);
    assert.ok(page.svg.includes('data-number="4"'));
    assert.ok(page.svg.includes('data-sequence-fragment="group"'));
  });
}

test('active executions can open inside a presentation group and finish after it',async()=>{
  const value=input([group('Review',[message(),{type:'activate',participant:'Tray'},message()]),{type:'deactivate',participant:'Tray'}]);
  const result=await render(value);
  assert.deepEqual(result.layout.executions.map(({participant,start,end})=>[participant,start,end]),[['Tray',232,304]]);
});

test('group lifetimes remain visible to their following siblings',()=>{
  const value=input([group('Release',[message(),message('Close',{kind:'destroy'})]),message()]);
  const result=validateModel(value);
  assert.equal(result.ok,false);
  assert.deepEqual(result.diagnostics.map(row=>[row.code,row.path]),[['destroyed-lifeline','events.1.to']]);
});

test('a named receiving point stays inside its group scope',()=>{
  const control={type:'space',height:21,point:'Receipt'};
  const send=message('Wait',{receiveAt:'Receipt'});
  assert.equal(validateModel(input([group('Receive',[send,control])])).ok,true);
  const outside=validateModel(input([group('Receive',[send]),control]));
  assert.deepEqual(outside.diagnostics.map(row=>[row.code,row.path]),[['sequence-receive-point-scope','events.0.events.0.receiveAt']]);
});

test('participants inside a group count toward the visible roster',async()=>{
  const value=input([group('Review',[message()])],{view:{unlinked:'hide'},participants:[...participants,{id:'Unlinked'}]});
  const result=await render(value);
  assert.deepEqual(result.layout.lifelines.map(row=>row.participant.id),['Desk','Tray']);
});

test('the latest count can be shown in a group heading through the event caption option',async()=>{
  const events=[start(7),message(),group('Receipt %autonumber%',[message()]),message()];
  const subtitle=result=>result.layout.frames[0].headerLines.join(' ');
  const [defaultModel,allEvents]=await Promise.all([
    render(input(events)),render(input(events,{numberingText:'all-events'})),
  ]);
  assert.equal(subtitle(defaultModel),'Receipt %autonumber%');
  assert.equal(subtitle(allEvents),'Receipt 7');
  assert.deepEqual(messages(allEvents).map(row=>row.number),[7,8,9]);
});

test('a presentation group renders under the legacy UML 1.4 profile',async()=>{
  const result=await render(input([group('Legacy review',[message()])],{umlVersion:'1.4'}));
  assert.deepEqual(result.layout.frames[0].headerLines,['Legacy review']);
});

for (const dialect of ['standard','star','script']) {
  test(`${dialect} projects a group body into its owning Interaction`,()=>{
    const model=input([group('Receipt',[{type:'note',over:['Tray'],label:'File the receipt'},message()]),message('Close')]);
    const xmi=exportXmi(model,{dialect});
    const doc=new DOMParser().parseFromString(xmi.xml,'application/xml');
    const typed=(type)=>Array.from(doc.getElementsByTagName('*')).filter(row=>row.getAttributeNS(sequenceXmiNamespace,'type')==='uml:'+type);
    assert.equal(typed('CombinedFragment').length,0);
    const [comment]=typed('Comment');
    assert.equal(comment.parentNode.getAttributeNS(sequenceXmiNamespace,'type'),'uml:Interaction');
    assert.equal(comment.getAttributeNS(sequenceXmiNamespace,'id'),xmiIdentity('event','events.0.events.0'));
    assert.equal(xmi.messageCount,2);
    assert.equal(xmi.model.events[0].type,'group');
  });
}
