import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, parseModel, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-split-junctions.json',import.meta.url),'utf8'));

test('split junctions stay on their visible axes while synchronization retains a bar', async () => {
  for(const renderer of ['inkstick','excalidraw']) for(const direction of ['down','right']) {
    const model = parseModel({...example,direction});
    const {layout,svg} = await render(model,{renderer,metadata:true});
    for(const id of ['divide','collect','sync']) {
      const node = layout.nodes.find(n=>n.node.id===id);
      const [long,short] = direction==='down'?[node.width,node.height]:[node.height,node.width];
      assert.equal(long,110);
      assert.equal(short,id==='sync'?12:2);
      assert.ok(svg.includes(`data-workflow-shape="${node.node.kind}"`));
      if(id==='sync') continue;
      for(const edge of layout.edges.filter(e=>e.edge.from===id||e.edge.to===id)) {
        const p=edge.edge.from===id?edge.points[0]:edge.points.at(-1);
        assert.equal(direction==='down'?p.y:p.x,direction==='down'?node.y+node.height/2:node.x+node.width/2);
      }
    }
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('hidden branch arms suppress only the visible junction strokes', async () => {
  const model = parseModel({...example,edges:example.edges.map(edge=>
    edge.from==='divide'||edge.to==='collect'?{...edge,style:{hidden:true}}:edge)});
  for(const renderer of ['inkstick','excalidraw']) {
    const {layout,svg} = await render(model,{renderer,metadata:true});
    assert.match(svg,/data-workflow-shape="split">\s*<\/g>/);
    assert.match(svg,/data-workflow-shape="split-merge">\s*<\/g>/);
    assert.equal(layout.nodes.length,model.nodes.length);
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('builders keep the new control stencils unlabeled and validation locates body errors', () => {
  const nodes = diagram('flowchart').node('split','divide').node('split-merge','collect').node('synchronization','sync').build().nodes;
  assert.deepEqual(nodes.map(n=>n.label),['','','']);
  const bad = validateModel({type:'activity',nodes:[{id:'a',kind:'split',label:'Hidden text',body:['member']}]});
  assert.equal(bad.ok,false);
  assert.ok(bad.diagnostics.some(d=>d.code==='flow-control-label'&&d.path==='nodes.0.label'));
  assert.ok(bad.diagnostics.some(d=>d.code==='flow-control-compartment'));
});
