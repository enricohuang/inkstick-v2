import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { describeLayoutTrace,diagram,render,renderPageFromResult } from '@inkstick/core';
const graph=(name,options={})=>diagram('class',options).traceLayout().class(name).class('Dock')
  .associate(name,'Dock',{label:name+' handoff'}).build();

test('ELK trace snapshots reflect actual measured input and final geometry',async()=>{
  const result=await render(graph('Intake'));
  const trace=result.layoutTrace; const [pass]=trace.passes;
  assert.deepEqual([trace.version,trace.diagramType,pass.provider],[1,'class','elk']);
  const files=new Map(trace.artifacts.map(file=>[file.fileName,file.text]));
  const input=JSON.parse(files.get(pass.input));const output=JSON.parse(files.get(pass.output));
  assert.ok(input.children.every(node=>node.width>0&&node.x===undefined));
  assert.ok(output.children.every(node=>Number.isFinite(node.x)&&Number.isFinite(node.y)));
  assert.equal(files.get('render.svg'),result.svg);
  assert.deepEqual(JSON.parse(files.get('layout.json')).edges[0].edge.from,'Intake');
  const described=describeLayoutTrace(trace);
  assert.equal(described.artifacts.at(-1).sha256,createHash('sha256').update(result.svg).digest('hex'));
});

test('concurrent renders, responsive appearances and page handles retain separate traces',async()=>{
  const responsive=graph('LightDock',{ exportOptions:{ svg:{responsiveColorScheme:true}, pages:{columns:2,rows:1} } });
  const [a,b,disabled]=await Promise.all([
    render(responsive),render(graph('DeepDock'),{renderer:'excalidraw'}),
    render(diagram('class').traceLayout(false).class('Disabled')),
  ]);
  assert.deepEqual(a.layoutTrace.passes.map(row=>row.input),['light/layout-001.elk.input.json','dark/layout-001.elk.input.json']);
  assert.equal(b.layoutTrace.renderer,'excalidraw');
  assert.ok(b.layoutTrace.artifacts.some(file=>file.text.includes('DeepDock')));
  assert.ok(a.layoutTrace.artifacts.every(file=>!file.text.includes('DeepDock')));
  assert.equal(disabled.layoutTrace,undefined);
  assert.ok(renderPageFromResult(a,2).width>0);
});
