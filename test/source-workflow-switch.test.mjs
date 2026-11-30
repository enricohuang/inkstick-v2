import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-switch.ink',import.meta.url),'utf8');

test('switches preserve guard text and join only continuing branches', async () => {
  const model = parseText(example);
  const predicate = model.nodes.find(node=>node.label==='Seal condition?');
  const merge = model.nodes.find(node=>node.kind==='merge');
  assert.deepEqual(model.edges.filter(edge=>edge.from===predicate.id).map(edge=>[edge.guard,edge.guardDisplay]),[
    ['Intact','plain'],['Loose','plain'],['Missing','plain'],
  ]);
  assert.equal(model.edges.filter(edge=>edge.to===merge.id).length,2);
  const finals = new Set(model.nodes.filter(node=>node.kind==='final').map(node=>node.id));
  assert.ok(model.edges.every(edge=>!finals.has(edge.from)));
  assert.equal(model.conditionalChains,undefined);
  for(const renderer of ['inkstick','excalidraw']) {
    const {svg,layout} = await render(example,{renderer,metadata:true});
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
    assert.equal(layout.edges.length,model.edges.length);
    assert.ok(svg.includes('Missing'));
  }
});

test('empty cases and nested cases have independent control-flow boundaries', () => {
  const model = parseText('start\nswitch (A)\ncase()\ncase (b)\nswitch (B)\ncase (x)\n:Record;\nendswitch\nendswitch\nstop');
  assert.equal(model.nodes.filter(node=>node.kind==='decision').length,2);
  assert.equal(model.nodes.filter(node=>node.kind==='merge').length,2);
  assert.ok(model.edges.some(edge=>edge.guard===''&&edge.guardDisplay==='plain'));
  const open = compileText('start\nswitch (A)\ncase (one)\n:Record;');
  assert.ok(open.ok);
  assert.deepEqual(open.diagnostics.map(row=>[row.code,row.location.line]),[['text-implicit-close',2]]);
  for (const alias of ['Case','Switch'])
    assert.equal(parseText(`${alias} -> Clerk: test`).type,'sequence');
});

test('duplicate, stray and missing cases carry exact source and guard origins', () => {
  const source = compileText('start\nswitch (Status)\n!include cases.ink\nendswitch',{
    sourceName:'inspection.ink',
    include:createMemoryIncludeResolver({'cases.ink':'  case (Review (seal))\n:Record;'}),
  });
  assert.ok(source.ok);
  const guard = source.sourceMap['edges.1.guard'];
  assert.deepEqual(guard,{line:1,column:9,file:'cases.ink',expansionTrace:[{line:3,column:1,file:'inspection.ink'}]});
  for(const [text,code,line] of [
    ['start\nswitch (A)\nendswitch','text-unsupported',2],
    ['start\ncase (a)','text-syntax',2],
    ['start\nswitch(A)\ncase(a)\ncase(a)\nendswitch','text-syntax',4],
    ['start\nswitch(A)\n:Premature;\ncase(a)\nendswitch','text-syntax',3],
    ['start\nswitch(A)\ncase(a)\nend switch','text-syntax',4],
  ]) {
    const failure=compileText(text);
    assert.equal(failure.ok,false);
    assert.deepEqual([failure.diagnostics[0].code,failure.diagnostics[0].location.line],[code,line]);
  }
});
