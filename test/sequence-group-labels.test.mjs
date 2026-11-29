import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, parseModel, render, rendererNames, richPlainText, SequenceSchema } from '@inkstick/core';

const fixture=JSON.parse(await readFile(new URL('../examples/sequence-group-labels.json',import.meta.url),'utf8'));
const participants=[{id:'Desk',label:'Desk'},{id:'Tray',label:'Tray'}];
const message={type:'message',from:'Desk',to:'Tray',label:'Confirm'};
const group=(options={})=>({type:'group',label:'Review',events:[message],...options});
const input=(event,options={})=>({version:1,type:'sequence',participants,events:[event],...options});
const detail=result=>result.layout.frames[0].labelLines;

for (const [options, expected] of [
  [{},[]],[{secondaryLabel:'Receipt'},['Receipt']],
  [{secondaryLabel:'Receipt',secondaryLabelNotation:'plain'},['Receipt']],
  [{secondaryLabel:'Receipt',secondaryLabelNotation:'bracketed'},['[Receipt]']],
  [{secondaryLabel:'',secondaryLabelNotation:'bracketed'},['[]']],
  [{secondaryLabel:'',secondaryLabelNotation:'plain'},[]],
  [{secondaryLabelNotation:'bracketed'},[]],
  [{secondaryLabel:'[Receipt]',secondaryLabelNotation:'bracketed'},['[[Receipt]]']],
  [{secondaryLabel:'Intake\nReturn',secondaryLabelNotation:'bracketed'},['[Intake','Return]']],
]) {
  test(`group detail ${JSON.stringify(options)} keeps its canonical text and display brackets`,async()=>{
    const model=input(group(options));
    const result=await render(model,{metadata:true});
    assert.deepEqual(detail(result),expected);
    assert.equal(extractDiagramMetadata(result.svg).model.events[0].secondaryLabel,options.secondaryLabel);
  });
}

test('the schema validates secondary text and notation independently',()=>{
  assert.ok(SequenceSchema.safeParse(input(group({secondaryLabelNotation:'bracketed'}))).success);
  assert.equal(SequenceSchema.safeParse(input(group({secondaryLabelNotation:'angled'}))).success,false);
  assert.equal(SequenceSchema.safeParse(input(group({secondaryLabel:99}))).success,false);
});

test('the builder legacy string argument and the explicit payload agree',()=>{
  const create=(options)=>diagram('sequence').participant('Desk').participant('Tray')
    .group('Review',body=>body.message('Desk','Tray','Confirm'),options).build();
  const expected=parseModel(input(group({secondaryLabel:'Receipt'})));
  assert.deepEqual(create('Receipt'),expected);
  assert.deepEqual(create({secondaryLabel:'Receipt'}),expected);
  assert.equal(create({secondaryLabel:'Receipt',secondaryLabelNotation:'bracketed'}).events[0].secondaryLabelNotation,'bracketed');
});

test('long detail text raises the body and keeps the tab width of the heading',async()=>{
  const short=await render(input(group({secondaryLabel:'Ready'})));
  const long=await render(input(group({secondaryLabel:'The receipt has a much longer explanation for the handling team and records the action they should take before transferring the parcel'})));
  assert.ok(long.layout.frames[0].labelLines.length>1);
  assert.equal(long.layout.frames[0].tabWidth,short.layout.frames[0].tabWidth);
  assert.ok(long.layout.rows[0].y>short.layout.rows[0].y);
});

test('group details opt in to interpolation at the same point as the main heading',async()=>{
  const events=[{type:'numbering',action:'start',start:7},message,
    group({label:'Receipt %autonumber%',secondaryLabel:'Item %autonumber%',secondaryLabelNotation:'bracketed'})];
  const defaultResult=await render(input(null,{events}));
  const expanded=await render(input(null,{events,numberingText:'all-events'}));
  assert.deepEqual(defaultResult.layout.frames[0].headerLines,['Receipt %autonumber%']);
  assert.deepEqual(detail(defaultResult),['[Item %autonumber%]']);
  assert.deepEqual(expanded.layout.frames[0].headerLines,['Receipt 7']);
  assert.deepEqual(detail(expanded),['[Item 7]']);
});

test('a group can show an empty bracketed counter before the first message',async()=>{
  const model=input(group({secondaryLabel:'%autonumber%',secondaryLabelNotation:'bracketed'}),{numberingText:'all-events',numbering:true});
  assert.deepEqual(detail(await render(model)),['[]']);
});

for (const renderer of rendererNames) {
  test(`${renderer} retains a passive link inside the visible secondary brackets`,async()=>{
    const result=await render(fixture,{renderer,metadata:false});
    assert.deepEqual(result.layout.frames.map(frame=>frame.labelLines.map(richPlainText).join(' ')),['[For receipt 12]','[Open the receipt]']);
    const doc=new DOMParser().parseFromString(result.svg,'image/svg+xml');
    const anchors=Array.from(doc.getElementsByTagName('a'));
    assert.equal(anchors.length,1);
    assert.equal(anchors[0].getAttribute('href'),'https://example.org/receipts');
    assert.equal(Array.from(anchors[0].getElementsByTagName('text')).map(node=>node.textContent).join(''),'Open the receipt');
  });
}
