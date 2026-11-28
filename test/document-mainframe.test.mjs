import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { MainframeSchema, SequenceMainframeSchema, diagram, parseDiagram, render, renderPage, renderText } from '@inkstick/core';

const model={type:'class',nodes:[{id:'Depot',kind:'class'}]};
const labeled=label=>({...model,mainframe:{label}});

test('Graph, Timing and Sequence builders use the same canonical frame schema', async () => {
  assert.equal(MainframeSchema,SequenceMainframeSchema);
  assert.equal(MainframeSchema.safeParse({label:''}).success,false);
  assert.equal(MainframeSchema.safeParse({label:'Review',x:10}).success,false);
  const graph=diagram('class').class('Depot').mainframe('Review').build();
  const seq=diagram('sequence').participant('Clerk').participant('Desk').message('Clerk','Desk','Intake').mainframe('Review').build();
  const timing=diagram('timing',{duration:3,unit:'s'}).track('queue','Queue',['ready','held'],'ready').mainframe('Review').build();
  for(const value of [graph,seq,timing]) assert.deepEqual(value.mainframe,{label:'Review'});
  const rendered=await render(timing);
  assert.match(rendered.svg,/data-mainframe="timing"/);
});

test('Graph mainframes surround the same family geometry in both styles', async () => {
  for (const renderer of ['inkstick','excalidraw']) {
    const [plain,frame]=await Promise.all([render(model,{renderer}),render(labeled('Review'),{renderer})]);
    assert.deepEqual(frame.layout,plain.layout);
    assert.deepEqual([frame.width-plain.width,frame.height-plain.height],[64,102]);
    const {mainframe,body}=frame.document;
    assert.deepEqual([mainframe.x,mainframe.y,mainframe.headerHeight,body.x,body.y],[16,16,38,32,70]);
    assert.deepEqual([body.width,body.height],[plain.document.body.width,plain.document.body.height]);
    assert.match(frame.svg,/data-mainframe="class"/);
  }
});

test('Mainframe-only and multiline labels reserve an independently measured tab', async () => {
  const input={type:'class',nodes:[],mainframe:{label:'Review\nAuthorize'}};
  for (const [renderer,width] of [['inkstick',160],['excalidraw',163]]) {
    const frame=await render(input,{renderer});
    assert.deepEqual([frame.width,frame.height],[width,128]);
    assert.deepEqual(frame.document.body,{x:width/2,y:96,width:0,height:0});
    assert.deepEqual(frame.document.mainframe.lines,['Review','Authorize']);
    assert.equal(frame.document.mainframe.headerHeight,64);
  }
});

test('Page margins, title and caption surround the framed body and preserve local anchors', async () => {
  const example=JSON.parse(await readFile(new URL('../examples/document-mainframe.json',import.meta.url),'utf8'));
  const [plain,offset]=await Promise.all([
    render(example),render({...example,pageStyle:{margin:{top:5,right:11,bottom:13,left:17},border:{color:'blue',width:3}}}),
  ]);
  assert.deepEqual(offset.layout,plain.layout);
  const {mainframe,body,blocks,pageBorder}=offset.document;
  assert.equal(mainframe.x,plain.document.mainframe.x+17);
  assert.equal(mainframe.y,plain.document.mainframe.y+5);
  assert.ok(mainframe.y>blocks[0].y+blocks[0].height);
  assert.ok(blocks[1].y>mainframe.y+mainframe.height);
  assert.ok(body.y>mainframe.y+mainframe.headerHeight);
  assert.equal(pageBorder.style.width,3);
  assert.match(offset.svg,/Warehouse operations/);
});

test('A rich heading reserves the complete supplied height and renders through terminal projection', async () => {
  const root={...labeled('<size:42>Review</size>\n**Approved**'),textFormat:'creole'};
  const result=await render(root);
  assert.ok(result.document.mainframe.headerHeight>64);
  assert.match(result.svg,/font-size="42"[^>]*>Review<\/text>/);
  assert.match(result.svg,/data-rich-run="true"[^>]*>Approved<\/text>/);
  const terminal=await renderText(root);
  assert.match(terminal.text,/Review/);
  assert.match(terminal.text,/Approved/);
  assert.match(terminal.text,/Depot/);
});

test('Logical Sequence pages retain the existing interaction frame and lifeline positions', async () => {
  const source=parseDiagram('Crew -> Dock: Load\nnewpage Receipt\nDock --> Crew: Sign');
  const diagram={...source,mainframe:{label:'Stock intake'}};
  const [first,second]=await Promise.all([renderPage(diagram,1),renderPage(diagram,2)]);
  assert.deepEqual(first.layout.lifelines.map(row=>row.x),second.layout.lifelines.map(row=>row.x));
  for (const rendered of [first,second]) {
    assert.ok(rendered.layout.mainframe);
    assert.equal(rendered.document.mainframe,undefined);
    assert.match(rendered.svg,/data-sequence-mainframe="true"/);
  }
});
