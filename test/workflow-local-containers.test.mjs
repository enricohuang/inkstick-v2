import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, parseModel, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-local-containers.json', import.meta.url),'utf8'));

test('group builder records local parentage without adding an arranged lane or a flow', () => {
  const model = diagram('activity')
    .group('intake','Intake',inside => {
      inside.node('action','prepare','Prepare the record');
      inside.node('swimlane','partition','Verify', {containerShape:'partition'});
      inside.within('partition', scope => scope.node('action','check','Check the seal'));
      inside.connect('prepare','check');
    },{containerShape:'group'})
    .group('reserved','Reserved',() => {},{container:true,containerShape:'card'})
    .node('action','finish','Finish')
    .build();
  assert.deepEqual(model.nodes.map(({id,parent})=>[id,parent]),[
    ['intake',undefined],['prepare','intake'],['partition','intake'],['check','partition'],
    ['reserved',undefined],['finish',undefined],
  ]);
  assert.equal(model.swimlanes,undefined);
  assert.deepEqual(model.edges.map(edge=>[edge.from,edge.to]),[['prepare','check']]);
});

test('local frames keep children, fixed caption ink and intentional empty space in both renderers', async () => {
  const model = parseModel(example);
  for(const renderer of ['inkstick','excalidraw']) {
    const {svg,layout} = await render(model,{renderer,metadata:true});
    const boxes = new Map(layout.nodes.map(node=>[node.node.id,node]));
    for(const id of ['register','verification','verify']) {
      const box=boxes.get(id), frame=boxes.get(box.node.parent);
      assert.ok(box.x > frame.x && box.x + box.width < frame.x + frame.width);
      assert.ok(box.y >= frame.y + frame.headerHeight && box.y + box.height < frame.y + frame.height);
    }
    for(const [id,shape] of [['intake','group'],['verification','partition'],['review','card'],['records','package'],['archive','rectangle']]) {
      const frame=boxes.get(id);
      assert.ok(svg.includes(`data-node="${id}" data-kind="${frame.node.kind}" data-container-shape="${shape}"`));
      assert.ok(frame.height>frame.headerHeight);
    }
    assert.equal(layout.nodes.length,model.nodes.length);
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('local shape validation distinguishes a workflow vertex, an arranged lane and a description stencil', () => {
  for (const [nodes,opts,code,path] of [
    [[{id:'a',kind:'action',containerShape:'group'}],{},'container-shape','nodes.0.containerShape'],
    [[{id:'lane',kind:'swimlane',containerShape:'partition'}],{swimlanes:['lane']},'container-shape','nodes.0.containerShape'],
    [[{id:'scope',kind:'group',containerShape:'card',descriptionShape:'card'}],{},'description-shape-conflict','nodes.0.descriptionShape'],
  ]) {
    const result = validateModel({type:'activity',nodes,...opts});
    assert.equal(result.ok,false);
    assert.ok(result.diagnostics.some(row=>row.code===code&&row.path===path));
  }
});
