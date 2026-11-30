import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram,render,StyleSchema } from '@inkstick/core';

test('graph body minimums are independent of text and template overhang',async()=>{
  assert.equal(StyleSchema.safeParse({minimumWidth:-1}).success,false);
  for(const renderer of ['inkstick','excalidraw']){
    const view=diagram('class').class('Intake','Intake',{style:{minimumWidth:282},templateParameters:['Parcel']})
      .class('Dock').associate('Intake','Dock',{label:'reserve bay'}).build();
    const result=await render(view,{renderer});
    assert.equal(result.layout.nodes[0].width,302);
    assert.equal(result.layout.edges[0].edge.from,'Intake');
    assert.match(result.svg,/reserve bay/);
  }
});

test('effective participant styles reserve their header minimum before placement',async()=>{
  const model=diagram('sequence',{styleRules:[{selector:{target:'participant',id:'Gate'},style:{minimumWidth:243}}]})
    .participant('Depot').participant('Gate').message('Depot','Gate','Request arrival').build();
  const result=await render(model);
  assert.equal(result.layout.lifelines[1].width,243);
  assert.ok(result.layout.lifelines[0].width<243);
  assert.match(result.svg,/Request arrival/);
});
