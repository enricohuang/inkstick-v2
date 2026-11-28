import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, render, renderPage, renderText, rendererNames } from '@inkstick/core';

const caption='|=Parcel|=Destination|\n|Box 17|East bay|\n|Box 18|West bay|';
const party='= Courier\n<code>\nroute_id\n</code>';
const create=()=>diagram('sequence',{textFormat:'creole'})
  .participant('Courier',party).participant('Dispatch')
  .message('Courier','Dispatch',caption)
  .message('Dispatch','Courier','Confirmed',{kind:'reply'});
const dom=svg=>new DOMParser().parseFromString(svg,'image/svg+xml');
const tags=(node,tag,attr,value)=>Array.from(node.getElementsByTagName(tag))
  .filter(row=>attr===undefined||row.getAttribute(attr)===value);
const yOf=node=>Number(node.getAttribute('transform').match(/^translate\([^ ]+ ([^)]+)\)/)[1]);

test('structured Lifeline header reserves its full height, and both drawing styles paint its face',async()=>{
  for(const renderer of rendererNames){
    const result=await render(create(),{renderer});
    const [line]=result.layout.lifelines;
    const height=line.captionRows.reduce((sum,part)=>sum+part.height,0);
    assert.equal(line.headerHeight,height+22);
    assert.equal(line.start,line.headerY+line.headerHeight);
    const [head]=tags(dom(result.svg),'g','data-participant','Courier');
    assert.equal(tags(head,'g','data-rich-block','heading').length,1);
    assert.equal(tags(head,'g','data-rich-block','code').length,1);
    assert.equal(line.participant.label,party);
  }
});

test('message table shifts the send row below each of its measured rows',async()=>{
  const result=await render(create());
  const [message,reply]=result.layout.rows;
  assert.equal(message.event.label,caption);
  assert.equal(message.captionRows[0].height,102);
  const [box]=tags(dom(result.svg),'g','data-message','0');
  assert.equal(tags(box,'g','data-rich-block','table').length,3);
  const last=tags(box,'text').at(-1);
  assert.ok(yOf(last)<message.y);
  assert.deepEqual([message.event.from,message.event.to,message.event.kind],['Courier','Dispatch','sync']);
  assert.deepEqual([reply.event.from,reply.event.to,reply.event.kind],['Dispatch','Courier','reply']);
  assert.ok(reply.y>message.y);
});

test('an oversized inline caption reserves more room before its arrow',async()=>{
  const normal=diagram('sequence',{textFormat:'creole'}).participant('A').participant('B').message('A','B','Prepare');
  const tall=diagram('sequence',{textFormat:'creole'}).participant('A').participant('B').message('A','B','<size:54>Prepare</size>');
  const [one,two]=await Promise.all([render(normal),render(tall)]);
  assert.ok(two.layout.rows[0].y>one.layout.rows[0].y);
  assert.ok(two.layout.rows[0].captionRows[0].height>54);
});

test('logical page cropping uses the measured top of a rich message',async()=>{
  const model=diagram('sequence',{textFormat:'creole',title:'Arrival %page%'}).participant('A').participant('B')
    .message('A','B','Initial')
    .pageBreak('Dispatch %page%')
    .message('B','A',caption,{kind:'reply'});
  const [whole,first,second]=await Promise.all([render(model),renderPage(model,1),renderPage(model,2)]);
  assert.equal(first.layout.rows.length,1);
  assert.equal(second.layout.rows.length,1);
  assert.deepEqual(whole.layout.lifelines.map(row=>[row.x,row.width]),second.layout.lifelines.map(row=>[row.x,row.width]));
  assert.equal(second.page.logical.title,'Dispatch 2');
  const [reply]=second.layout.rows;
  const group=tags(dom(second.svg),'g','data-message','1')[0];
  const values=tags(group,'text');
  assert.equal(tags(group,'g','data-rich-block','table').length,3);
  assert.ok(yOf(values[0])<reply.y);
  assert.ok(yOf(values[0])>second.layout.lifelines[0].start);
  assert.equal(reply.event.label,caption);
});

test('plain mode continues to render table markers as literal Sequence display strings',async()=>{
  const model=diagram('sequence').participant('A').participant('B').message('A','B','|=Item|=State|');
  const result=await render(model);
  assert.equal(tags(dom(result.svg),'g','data-rich-block','table').length,0);
  assert.match(result.svg,/\|=Item\|=State\|/);
  assert.equal(result.layout.rows[0].captionRows,undefined);
});

test('the same Sequence model projects its structured captions to printable terminal cells',async()=>{
  const view=await renderText(create());
  assert.match(view.text,/Parcel \| Destination/);
  assert.match(view.text,/Box 18 \| West bay/);
  assert.match(view.text,/Courier/);
  assert.equal(view.model.events[0].label,caption);
});
