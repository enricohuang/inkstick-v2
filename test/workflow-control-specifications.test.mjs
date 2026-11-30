import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-join-specification.ink',import.meta.url),'utf8');

test('specifications reserve caption space while edges still meet the unchanged JoinNode bar', async () => {
  const model = parseText(example);
  const join = model.nodes.find(node=>node.kind==='join');
  assert.deepEqual(join.constraints,['both records are approved']);
  const plain = {...model,nodes:model.nodes.map(n=>n.id===join.id?{...n,constraints:[]}:n)};
  for(const renderer of ['inkstick','excalidraw']) {
    const baseline = await render(plain,{renderer});
    const {layout,svg} = await render(model,{renderer,metadata:true});
    const before = baseline.layout.nodes.find(n=>n.node.id===join.id);
    const bar = layout.nodes.find(n=>n.node.id===join.id);
    assert.deepEqual([bar.width,bar.height],[before.width,before.height]);
    const spec = layout.annotations.find(a=>a.node===join.id && a.role==='control-specification');
    assert.ok(spec.x > bar.x + bar.width);
    assert.equal(spec.lines.join(' '),'{both records are approved}');
    for(const edge of layout.edges.filter(e=>e.edge.from===join.id||e.edge.to===join.id)) {
      const contact = edge.edge.from===join.id?edge.points[0]:edge.points.at(-1);
      assert.ok(contact.x>=bar.x-1&&contact.x<=bar.x+bar.width+1);
      assert.ok(contact.y>=bar.y-1&&contact.y<=bar.y+bar.height+1);
    }
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('an unconnected decision cue and its control specification keep independent space', async () => {
  const {layout} = await render({type:'activity',nodes:[
    {id:'review',kind:'decision',label:'Ready?',outgoingLabel:'Manual escalation required',
      constraints:['signatures and completed intake are present','submitted before noon']},
  ]});
  const cue = layout.annotations.find(a=>a.role==='outgoing-label');
  const specification = layout.annotations.find(a=>a.role==='control-specification');
  assert.ok(cue.x+cue.width<specification.x);
});

test('closer specifications retain their physical include columns and merge semantics', () => {
  const written = '  end merge { reviewed and signed }';
  const compile=compileText('start\nfork\n:First;\nfork again\n:Second;\n!include end.ink\nstop',{
    sourceName:'review.ink',include:createMemoryIncludeResolver({'end.ink':written}),
  });
  assert.ok(compile.ok);
  const index=compile.input.nodes.findIndex(node=>node.kind==='merge');
  assert.deepEqual(compile.input.nodes[index].constraints,['reviewed and signed']);
  const origin=compile.sourceMap[`nodes.${index}.constraints.0`];
  assert.deepEqual(origin,{line:1,column:written.indexOf('reviewed')+1,file:'end.ink',
    expansionTrace:[{line:6,column:1,file:'review.ink'}]});
});
