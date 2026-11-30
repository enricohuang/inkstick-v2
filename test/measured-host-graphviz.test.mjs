import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { createRenderFingerprint,diagram,GraphvizProcessError,render,renderText } from '@inkstick/core';
const dot=process.env.INKSTICK_TEST_DOT ?? '/usr/bin/dot';
const model=diagram('class',{direction:'right'}).layoutEngine('graphviz')
  .class('Receiving').class('Shipping').associate('Receiving','Shipping',{label:'reserve the loading bay'}).build();

test('the provider applies strict failures and retains availability warnings',async()=>{
  const executable='/no-local-graphviz-installation/dot';
  await assert.rejects(render(model,{graphviz:{executable}}),error=>error instanceof GraphvizProcessError&&error.diagnostics[0].code==='graphviz-executable');
  const result=await render(model,{graphviz:{executable,fallback:'available'}});
  assert.equal(result.diagnostics[0].code,'graphviz-fallback');
  assert.match(result.svg,/reserve the loading bay/);
});

test('native positions, both drawing styles and terminal output share semantic edges',{skip:!existsSync(dot)},async()=>{
  const graphviz={executable:dot};
  for(const renderer of ['inkstick','excalidraw']){
    const {layout,svg}=await render(model,{graphviz,renderer,metadata:true});
    assert.ok(layout.nodes[1].x>layout.nodes[0].x);
    assert.deepEqual(layout.edges.map(row=>[row.edge.kind,row.edge.from,row.edge.to]),[['association','Receiving','Shipping']]);
    assert.match(svg,/reserve the loading bay/);assert.ok(!svg.includes(dot));
  }
  assert.match((await renderText(model,{graphviz})).text,/Receiving/);
  assert.notEqual(createRenderFingerprint(model,{graphviz}).engine,createRenderFingerprint(model).engine);
});
