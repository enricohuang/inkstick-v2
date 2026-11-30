import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-local-workflow-containers.ink',import.meta.url),'utf8');

test('compact containers carry actual ownership with no synthetic flow', async () => {
  const model = parseText(example);
  const nodes = new Map(model.nodes.map(node=>[node.id,node]));
  assert.deepEqual(model.edges.map(({from,to})=>[nodes.get(from).label,nodes.get(to).label]),[
    [undefined,'Register the record'],['Register the record','Compare the seal'],
    ['Compare the seal','Archive the receipt'],['Archive the receipt',undefined],
  ]);
  const compare = model.nodes.find(node=>node.label==='Compare the seal');
  assert.equal(nodes.get(compare.parent).label,'Verification');
  assert.equal(nodes.get(nodes.get(compare.parent).parent).label,'Intake review');
  assert.equal(model.nodes.find(node=>node.label==='Reserved review').container,true);
  for (const renderer of ['inkstick','excalidraw']) {
    const {svg} = await render(example,{renderer,metadata:true});
    for (const shape of ['group','partition','card','package']) assert.ok(svg.includes(`data-container-shape="${shape}"`));
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('empty and brace-free Activity scopes coexist with structural and Sequence grammar', () => {
  assert.equal(parseText('group Reserved {\n}').nodes[0].container,true);
  assert.equal(parseText('partition Reserved {\n}').nodes[0].kind,'swimlane');
  const open = compileText('group Inspection\n:Check;');
  assert.ok(open.ok);
  assert.equal(open.input.nodes[1].parent,open.input.nodes[0].id);
  assert.equal(open.diagnostics[0].code,'text-implicit-close');
  assert.equal(parseText('group Conversation\nClerk -> Archive: sync\nend').type,'sequence');
  assert.equal(parseText('package Records {\nclass Receipt\n}').type,'class');
});

test('color precedence and actual flow anchors preserve physical include ownership', () => {
  const written = '  group #red "Seal desk" #blue {\n :Begin;\n label retry\n :Check;\n goto retry\n}';
  const result = compileText('start\n!include field.ink\nstop',{
    sourceName:'pickup.ink',
    include:createMemoryIncludeResolver({'field.ink':written}),
  });
  assert.ok(result.ok);
  const scope = result.input.nodes[1];
  assert.equal(scope.style.background,'#ff0000');
  assert.equal(result.input.flowAnchors[0].parent,scope.id);
  assert.equal(result.sourceMap['nodes.1.style.background'].column,written.indexOf('#red')+1);
  assert.equal(result.sourceMap['flowAnchors.0.parent'].file,'field.ink');
  const warning = result.diagnostics[0];
  assert.equal(warning.code,'text-container-color-noop');
  assert.equal(warning.location.column,written.indexOf('#blue')+1);
  assert.equal(warning.location.expansionTrace[0].line,2);
});
