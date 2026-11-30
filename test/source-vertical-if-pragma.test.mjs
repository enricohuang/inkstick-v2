import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-vertical-chains.ink',import.meta.url),'utf8');
const body = 'start\nif (Ready?) then\n:Check;\nelseif (Archived?) then\n:Close;\nendif\nstop';

test('global pragma selects an actual predicate column for compact source', async () => {
  const model = parseText(example);
  assert.equal(model.layoutOptions.conditionalLayout,'vertical');
  for (const renderer of ['inkstick','excalidraw']) {
    const {svg,layout} = await render(example,{renderer,metadata:true});
    const predicates = model.conditionalChains[0].decisions.map(id=>layout.nodes.find(node=>node.node.id===id));
    const centers = predicates.map(node=>[node.x+node.width/2,node.y+node.height/2]);
    assert.ok(centers.every(point=>Math.abs(point[0]-centers[0][0])<1));
    assert.ok(centers[0][1]<centers[1][1]&&centers[1][1]<centers[2][1]);
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
  const late = parseText('!pragma useVerticalIf off\n'+body+'\n!PRAGMA UseVerticalIf TRUE');
  assert.equal(late.layoutOptions.conditionalLayout,'vertical');
  const horizontal = parseText(body);
  const verticalNodes = horizontal.nodes.map(node => {
    if (node.kind !== 'merge') return node;
    const { style, ...diamond } = node;
    assert.deepEqual(style, { mergeStyle: 'wire' });
    return diamond;
  });
  assert.deepEqual(late.nodes, verticalNodes);
  assert.deepEqual(late.edges, horizontal.edges);
});

test('unknown values and unrelated diagram families have located warnings', () => {
  const malformed = compileText(body+'\n!include preference.ink',{
    sourceName:'review.ink',
    include:createMemoryIncludeResolver({'preference.ink':'  !pragma useVerticalIf yes'}),
  });
  assert.ok(malformed.ok);
  assert.equal(malformed.input.layoutOptions.conditionalLayout,'horizontal');
  assert.equal(malformed.diagnostics[0].code,'text-pragma-fallback');
  assert.deepEqual(malformed.diagnostics[0].location,{
    line:1,column:25,file:'preference.ink',expansionTrace:[{line:8,column:1,file:'review.ink'}],
  });
  for (const [type,source] of [
    ['class','class Clerk'],['sequence','participant Clerk\nClerk -> Clerk : sign'],['timing','concise Work\n@0\nWork is Ready'],
  ]) {
    const result = compileText('!pragma useVerticalIf on\n'+source);
    assert.ok(result.ok,JSON.stringify(result.diagnostics));
    assert.equal(result.input.type,type);
    assert.equal(result.input.layoutOptions?.conditionalLayout,undefined);
    assert.deepEqual(result.diagnostics.map(row=>row.code),['text-pragma-noop']);
  }
});

test('multiline action and classifier bodies keep pragma-like rows as caption data', () => {
  const activity = parseText('start\n:Title\n!pragma useVerticalIf on\nEnd;\nstop');
  assert.equal(activity.layoutOptions?.conditionalLayout,undefined);
  assert.match(activity.nodes[1].label,/!pragma useVerticalIf on/);
  const clazz = parseText('class Clerk {\n!pragma useVerticalIf on\n}');
  assert.equal(clazz.layoutOptions?.conditionalLayout,undefined);
  assert.deepEqual(clazz.nodes[0].attributes,['!pragma useVerticalIf on']);
});
