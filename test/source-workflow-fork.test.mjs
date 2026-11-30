import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-fork.ink',import.meta.url),'utf8');

test('forks share one source and keep an authored continuation at the join', async () => {
  const model = parseText(example);
  const fork = model.nodes.find(node=>node.kind==='fork');
  const join = model.nodes.find(node=>node.kind==='join');
  const branchIds = model.nodes.filter(node=>['Count the loaded parcels','Review the signed receipts'].includes(node.label)).map(node=>node.id);
  assert.deepEqual(model.edges.filter(edge=>edge.from===fork.id).map(edge=>edge.to),branchIds);
  assert.deepEqual(model.edges.filter(edge=>edge.to===join.id).map(edge=>edge.from),branchIds);
  for(const renderer of ['inkstick','excalidraw']) {
    const {svg,layout} = await render(example,{renderer,metadata:true});
    assert.ok(svg.includes('data-kind="fork"')&&svg.includes('data-kind="join"'));
    assert.ok(layout.edges.every(edge=>edge.points.every(point=>Number.isFinite(point.x)&&Number.isFinite(point.y))));
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('merge closers and nested forks preserve branch-local termination', () => {
  const merged = parseText('start\nfork\n:First;\nfork again\n:Second;\nend merge\nstop');
  assert.ok(merged.nodes.some(node=>node.kind==='merge'));
  assert.ok(merged.nodes.every(node=>node.kind!=='join'));

  const nested = parseText('start\nfork\n:First;\nstop\nfork again\nfork\n:Draft;\nfork again\n:Review;\nend fork\nend fork\nstop');
  assert.equal(nested.nodes.filter(node=>node.kind==='join').length,2);
  const finals = new Set(nested.nodes.filter(node=>node.kind==='final').map(node=>node.id));
  assert.ok(nested.edges.every(edge=>!finals.has(edge.from)));
  const closed = parseText('start\nfork\nstop\nfork again\nend\nend fork');
  assert.ok(closed.nodes.every(node=>node.kind!=='join'));
});

test('fork issues and implicit closures retain their physical locations', () => {
  const source=compileText('start\n!include parallel.ink',{
    sourceName:'review.ink',include:createMemoryIncludeResolver({'parallel.ink':'  fork\n:Count;\nfork again\n:Verify;'}),
  });
  assert.ok(source.ok);
  assert.equal(source.diagnostics[0].code,'text-implicit-close');
  assert.deepEqual(source.diagnostics[0].location,{line:1,column:3,file:'parallel.ink',expansionTrace:[{line:2,column:1,file:'review.ink'}]});
  for(const line of ['fork again','end fork','end merge']){
    const bad=compileText('start\n  '+line);
    assert.equal(bad.ok,false);
    assert.deepEqual(bad.diagnostics[0].location,{line:2,column:3});
  }
});
