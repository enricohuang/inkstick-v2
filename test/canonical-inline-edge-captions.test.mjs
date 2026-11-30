import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { extractDiagramMetadata, render } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/canonical-inline-edge-captions.json', import.meta.url)));

test('inline captions are measured onto the shaft and keep State transition data', async () => {
  for (const renderer of ['inkstick','excalidraw']) for (const engine of ['elk','graphviz']) {
    const input={...fixture,layoutOptions:{...fixture.layoutOptions,engine}};
    const {layout,svg}=await render(input,{renderer,metadata:true});
    const [review,approve]=layout.edges;
    const label=review.labels[0];
    assert.equal(label.inlineNode,true);
    assert.ok(review.points.some((a,i)=>{
      const b=review.points[i+1];
      return b&&Math.abs(a.y-b.y)<1e-6&&a.y>label.y&&a.y<label.y+label.height&&
        Math.min(a.x,b.x)<=label.x&&Math.max(a.x,b.x)>=label.x+label.width;
    }));
    assert.equal(approve.labels[0].inlineNode,undefined);
    assert.ok(svg.includes('data-edge-label-node="true" data-label-edge="Review"'));
    assert.ok(svg.includes('data-edge-label-frame="Review"'));
    assert.ok(svg.includes('data-target-marker="open"'));
    assert.deepEqual(extractDiagramMetadata(svg).model.edges.map(({from,to,trigger,guard,effect})=>[from,to,trigger,guard,effect]),
      [['Waiting','Reviewing','submit','ready','record'],['Reviewing','Complete','approve',undefined,undefined]]);
  }
});

test('inline labels without frame paint remain transparent and absent captions keep their usual route', async () => {
  const input = {...fixture,edges:fixture.edges.map(edge=>edge.id==='Review'?{...edge,labelFrameStyle:undefined}:
    {...edge,trigger:undefined,labelPlacement:'node',labelFrameStyle:{background:'pink'}})};
  const {layout,svg}=await render(input);
  assert.equal(layout.edges[0].labels[0].inlineNode,true);
  assert.equal(layout.edges[1].labels.length,0);
  assert.equal(svg.includes('data-edge-label-frame'),false);
});
