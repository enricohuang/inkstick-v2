import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseDiagram, render, renderDocuments, renderPage, renderText, validate } from '@inkstick/core';

const graph = {type:'class',nodes:[]};
const sequence = {type:'sequence',participants:[],events:[]};
const hasNoBody = result => {
  assert.deepEqual([result.document.body.width,result.document.body.height],[0,0]);
  assert.ok(result.width>0 && result.height>0);
};

test('An explicit caption or legend admits a metadata-only Class or Sequence sheet', async () => {
  for (const base of [graph,sequence]) {
    for (const fields of [{caption:{text:'Cover sheet'}},{legend:{text:'Ready'}},{caption:{text:''}}]) {
      const input = { ...base, ...fields };
      const validation = validate(input);
      assert.equal(validation.ok,true);
      assert.equal(validation.diagram.type,base.type);
      const result=await render(input);
      hasNoBody(result);
      assert.equal(result.document.blocks.length,1);
    }
  }
  const cover=diagram('class',{caption:{text:'Summary'}});
  hasNoBody(await render(cover));
});

test('A bare body or string description leaves ordinary validation active', () => {
  for (const [base,code] of [[graph,'empty-diagram'],[sequence,'sequence-empty-view']]) {
    for (const input of [base,{...base,description:'Unannotated model'}])
      assert.equal(validate(input).diagnostics[0].code,code);
  }
  const event = {type:'page-break',title:'Later'};
  assert.equal(validate({...sequence,events:[event],caption:{text:'Misplaced'}}).diagnostics[0].code,'sequence-empty-view');
});

test('Explicit empty views have the intentional small Class and Sequence canvas sizes', async () => {
  for (const [base,dimensions] of [[graph,[16,16]],[sequence,[128,80]]]) {
    const empty=await render({...base,emptyView:true});
    assert.deepEqual([empty.width,empty.height],dimensions);
    assert.deepEqual(empty.document.blocks,[]);
  }
});

test('A standalone metadata box preserves measured sheet dimensions in both styles', async () => {
  const cases = [
    ['caption Cover sheet',[143,106],[158,106]], ['title Review',[143,121],[156,121]],
    ['header Audit',[95,106],[101,106]], ['legend A = wire',[156,138],[159,138]],
    ['footer Revision',[111,106],[120,106]],
  ];
  for (const [source,inkstick,excalidraw] of cases) {
    for (const [renderer,expected] of Object.entries({inkstick,excalidraw})) {
      const drawing=await render(source,{renderer});
      hasNoBody(drawing);
      assert.deepEqual([drawing.width,drawing.height],expected,source);
    }
  }
  assert.equal(parseDiagram({...graph,header:{text:'Ready'}}).header.alignment,'right');
  assert.equal(parseDiagram({...graph,header:{text:'Ready',alignment:'center'}}).header.alignment,'center');
});

test('Page margins and outlines surround only the measured sheet content', async () => {
  const input={...graph,caption:{text:'Cover sheet'}};
  const plain=await render(input);
  const drawn=await render({...input,pageStyle:{margin:{top:4,right:10,bottom:7,left:13},border:{color:'blue',width:2}}});
  hasNoBody(drawn);
  assert.deepEqual([drawn.width-plain.width,drawn.height-plain.height],[23,11]);
  assert.equal(drawn.document.blocks[0].x,plain.document.blocks[0].x+13);
  assert.equal(drawn.document.blocks[0].y,plain.document.blocks[0].y+4);
  assert.match(drawn.svg,/data-page-border="true"/);
});

test('Metadata-only Sequence page selection expands numbered captions without lifeline records', async () => {
  const input={...sequence,caption:{text:'Sheet %page% of %lastpage%'}};
  const whole=await render(input);
  const page=await renderPage(input,1);
  hasNoBody(page);
  assert.match(whole.svg,/Sheet %page% of %lastpage%/);
  assert.match(page.svg,/Sheet 1 of 1/);
  assert.equal(page.page.logical.number,1);
  assert.deepEqual(page.layout.lifelines,[]);
});

test('A collection keeps explicit metadata sheets distinct from the family drawing', async () => {
  const source='title Cover\nnewpage\nclass Manifest\nnewpage\nfooter Review';
  const [cover,body,review]=await renderDocuments(source);
  hasNoBody(cover);
  hasNoBody(review);
  assert.ok(body.document.body.width>0);
  assert.deepEqual([cover,body,review].map(item=>item.sourceDocument.sourcePage.number),[1,2,3]);
  const individual=await renderDocuments('@startuml\ncaption Cover\n@enduml\n@startuml\nclass Report\n@enduml');
  assert.equal(individual.length,2);
  hasNoBody(individual[0]);
});

test('The cover-sheet example renders in both styles and the terminal output contains only its document text', async () => {
  const source=await readFile(new URL('../examples/document-cover.ink',import.meta.url),'utf8');
  for (const renderer of ['inkstick','excalidraw']) {
    const renderResult=await render(source,{renderer});
    hasNoBody(renderResult);
    assert.deepEqual(renderResult.document.blocks.map(row=>row.role),['header','title','caption','footer']);
  }
  const terminal=await renderText(source);
  for (const phrase of ['Receiving desk','Incoming stock audit','Inspection notes','April workshop edition'])
    assert.ok(terminal.text.includes(phrase));
});
