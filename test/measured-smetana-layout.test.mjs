import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText,diagram,layoutGraph,parseDiagram,renderSvg,renderText,SmetanaError } from '@inkstick/core';
const jar=process.env.INKSTICK_TEST_SMETANA_JAR;
const source='class Receiving\nclass Shipping\nReceiving --> Shipping : manifest';
const build=(direction, engine='smetana')=>diagram('class',{direction}).layoutEngine(engine)
  .class('Receiving').class('Shipping').associate('Receiving','Shipping',{label:'manifest'}).build();

test('Smetana appears in the canonical model and source without loading a host',async()=>{
  const value=compileText('!pragma layout vizjs\n!pragma layout smetana\n'+source);
  assert.ok(value.ok,JSON.stringify(value.diagnostics));
  assert.equal(value.input.layoutOptions.engine,'smetana');
  assert.deepEqual(parseDiagram(build('right')),build('right'));
  await assert.rejects(layoutGraph(build('right')),error=>error instanceof SmetanaError && error.diagnostics[0].path==='layoutOptions.engine');
});

test('the pinned Smetana ranks all four directions with intact authored routes',{skip:!jar},async()=>{
  for(const renderer of ['inkstick','excalidraw'])for(const direction of ['right','left','up','down']) {
    const layout=await layoutGraph(build(direction), { renderer,smetana:{jar} });
    const axis=['up','down'].includes(direction)?'y':'x';
    assert.equal(Math.sign(layout.nodes[1][axis]-layout.nodes[0][axis]),['up','left'].includes(direction)?-1:1);
    assert.deepEqual(layout.edges.map(row=>[row.edge.from,row.edge.to]),[['Receiving','Shipping']]);
    assert.ok(layout.edges[0].points.length>=2);
  }
  assert.match(await renderSvg(build('right'),{smetana:{jar}}),/manifest/);
  assert.match((await renderText(build('right'),{smetana:{jar}})).text,/Receiving/);
});
