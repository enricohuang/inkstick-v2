import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-vertical-conditional-arms.json', import.meta.url), 'utf8'));
const pairs = [['record','reopen'],['signature','inspect'],['approved','archive']];

test('vertical predicates share an axis while their measured branch entries occupy the right', async () => {
  for (const engine of ['elk','graphviz']) for (const renderer of ['inkstick','excalidraw']) {
    const model = parseModel({...example,layoutOptions:{...example.layoutOptions, engine}});
    const { layout, svg } = await render(model,{renderer,metadata:true});
    const boxes = new Map(layout.nodes.map(box=>[box.node.id,box]));
    const centers = pairs.map(([predicate,entry]) => {
      const box = boxes.get(predicate), branch = boxes.get(entry);
      assert.ok(branch.x > box.x + box.width, JSON.stringify([engine,renderer,predicate,box.x,branch.x]));
      assert.ok(branch.y < box.y + box.height && branch.y + branch.height > box.y);
      return {x:box.x + box.width/2,y:box.y + box.height/2};
    });
    assert.ok(centers.every(center=>Math.abs(center.x-centers[0].x)<1));
    assert.ok(centers[0].y < centers[1].y && centers[1].y < centers[2].y);
    for (const [from,to] of [['record','signature'],['signature','approved']]) {
      const route = layout.edges.find(edge=>edge.edge.from===from&&edge.edge.to===to);
      assert.ok(route.points.every(point=>Math.abs(point.x-centers[0].x)<1));
      assert.ok(route.labels[0].x > centers[0].x);
    }
    assert.ok(boxes.get('merge').y > boxes.get('approved').y);
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('unranked and shared branch entries stay ordinary nodes across draws', async () => {
  const model = parseModel({...example, edges:[
    ...example.edges.map(edge=>edge.to==='inspect'?{...edge,rankConstraint:false}:edge),
    {from:'signature',to:'reopen',kind:'control-flow',guard:'needs a fresh copy'},
  ]});
  const { layout, svg } = await render(model,{metadata: true});
  assert.equal(layout.nodes.length,model.nodes.length);
  assert.equal(layout.edges.length,model.edges.length);
  assert.deepEqual(extractDiagramMetadata(svg).model,model);
  assert.equal(layout.edges.filter(edge=>edge.edge.to==='reopen').length,2);
  assert.ok(layout.edges.every(edge=>edge.points.every(point=>Number.isFinite(point.x)&&Number.isFinite(point.y))));
});
