import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-conditional-swimlanes.json', import.meta.url), 'utf8'));
const center = node => [node.x + node.width/2, node.y + node.height/2];

test('vertical predicate rows align inside fixed lane owners and retain cross-lane flows', async () => {
  for (const renderer of ['inkstick','excalidraw']) for (const engine of ['elk','graphviz']) {
    const model = parseModel({...example,layoutOptions:{conditionalLayout:'vertical',engine}});
    const { layout, svg } = await render(model,{renderer,metadata:true});
    const boxes = new Map(layout.nodes.map(node=>[node.node.id,node]));
    const xs = ['record','signature','approved'].map(id=>center(boxes.get(id))[0]);
    assert.ok(xs.every(x=>Math.abs(x-xs[0])<1),JSON.stringify([renderer,engine,xs]));
    for (const [from,to] of [['record','reopen'],['signature','inspect'],['approved','archive']]) {
      const a = boxes.get(from), b = boxes.get(to);
      assert.ok(Math.abs(center(a)[1]-center(b)[1])<1);
      assert.ok(a.x + a.width < b.x);
      const owner = boxes.get(b.node.parent);
      assert.ok(b.x>owner.x&&b.x+b.width<owner.x+owner.width);
    }
    assert.equal(layout.edges.length,model.edges.length);
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('horizontal predicates share a rank and follow chain order even when nodes were written in reverse', async () => {
  const variant = {...example,nodes:[...example.nodes].reverse(),layoutOptions:{conditionalLayout:'horizontal'}};
  for (const renderer of ['inkstick','excalidraw']) {
    const { layout } = await render(variant,{renderer});
    const ids = ['record','signature','approved'];
    const [a,b,c] = ids.map(id=>center(layout.nodes.find(node=>node.node.id===id)));
    assert.ok(Math.abs(a[1]-b[1])<1&&Math.abs(b[1]-c[1])<1);
    assert.ok(a[0]<b[0]&&b[0]<c[0]);
  }
});

test('predicates in different lanes keep their authored owners', async () => {
  const model = parseModel({...example, nodes:example.nodes.map(node=>
    node.id==='signature'?{...node,parent:'records'}:node)});
  const { layout } = await render(model);
  const boxes = new Map(layout.nodes.map(node=>[node.node.id,node]));
  const signature = boxes.get('signature'), records = boxes.get('records');
  assert.ok(signature.x>records.x&&signature.x+signature.width<records.x+records.width);
  assert.equal(signature.node.parent,'records');
  assert.ok(layout.edges.every(edge=>edge.points.every(point=>Number.isFinite(point.x)&&Number.isFinite(point.y))));
});
