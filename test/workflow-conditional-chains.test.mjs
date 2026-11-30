import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ConditionalChainSchema, diagram, extractDiagramMetadata, parseModel, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-conditional-chain.json', import.meta.url), 'utf8'));

test('builders and JSON record chain identity using existing guarded fallbacks', () => {
  const decisions = ['urgent','known'];
  const builder = diagram('activity')
    .node('decision','urgent','Urgent?')
    .node('decision','known','Known issue?')
    .connect('urgent','known','control-flow',{ guard:'no' })
    .conditionalChain(decisions, 'vertical');
  decisions.reverse();
  const model = builder.build();
  assert.deepEqual(model.conditionalChains, [{ decisions:['urgent','known'], layout:'vertical' }]);
  assert.deepEqual(model.conditionalChains, [ConditionalChainSchema.parse(model.conditionalChains[0])]);
  assert.equal(model.edges[0].guard, 'no');
  assert.equal(validateModel(example).ok,true);
});

test('validation locates missing predicates, duplicate decisions, fallbacks and owner conflicts', () => {
  for (const [input,code,path] of [
    [{...example, conditionalChains:[{decisions:['urgent','missing']}]},'conditional-chain-decision','conditionalChains.0.decisions.1'],
    [{...example, conditionalChains:[{decisions:['urgent','urgent']}]},'conditional-chain-duplicate','conditionalChains.0.decisions.1'],
    [{...example, conditionalChains:[{decisions:['known','urgent']}]},'conditional-chain-flow','conditionalChains.0.decisions.1'],
    [{...example, edges:example.edges.map(edge=>edge.to==='known'?{...edge,kind:'object-flow'}:edge)},'conditional-chain-flow','conditionalChains.0.decisions.1'],
    [{type:'class',nodes:[{id:'Depot',kind:'class'}],layoutOptions:{conditionalLayout:'vertical'}},'conditional-layout-family','layoutOptions.conditionalLayout'],
  ]) {
    const result = validateModel(input);
    assert.equal(result.ok,false);
    assert.ok(result.diagnostics.some(row=>row.code===code&&row.path===path),JSON.stringify(result.diagnostics));
  }
  const overridden = validateModel({
    ...example,
    edges:example.edges.map(edge=>edge.to==='known'?{...edge,layout:{direction:'down'}}:edge),
  });
  assert.ok(overridden.ok);
  assert.ok(overridden.diagnostics.some(row=>row.code==='conditional-layout-conflict'&&row.severity==='warning'));
});

test('horizontal and vertical chains arrange predicates while retaining the original model', async () => {
  for (const renderer of ['inkstick','excalidraw']) for (const direction of ['horizontal','vertical']) {
    const model = parseModel({...example,layoutOptions:{conditionalLayout:'horizontal'},
      conditionalChains:[{decisions:['urgent','known'],layout:direction}]});
    const { svg, layout } = await render(model,{renderer,metadata:true});
    const predicates = ['urgent','known'].map(id=>layout.nodes.find(item=>item.node.id===id));
    const [first, second] = predicates.map(item=>[item.x+item.width/2,item.y+item.height/2]);
    if (direction==='horizontal') {
      assert.ok(first[0]<second[0]);
      assert.ok(Math.abs(first[1]-second[1])<1,JSON.stringify([renderer,direction,first,second]));
    } else {
      assert.ok(first[1]<second[1]);
      assert.ok(Math.abs(first[0]-second[0])<1,JSON.stringify([renderer,direction,first,second]));
    }
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
    assert.equal(layout.edges.length,model.edges.length);
    assert.ok(layout.edges.every(edge=>edge.points.every(point=>Number.isFinite(point.x)&&Number.isFinite(point.y))));
  }
});
