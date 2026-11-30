import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-conditional-chains.ink', import.meta.url), 'utf8');

test('elseif records ordered existing predicates and actual fallback guards', async () => {
  const model = parseText(example);
  const [chain] = model.conditionalChains;
  const [first,second] = chain.decisions;
  const byId = new Map(model.nodes.map(node=>[node.id,node]));
  assert.deepEqual(chain.decisions.map(id=>byId.get(id).label), ['Intake packet is complete?','Archive has a signed copy?']);
  const fallback = model.edges.find(edge=>edge.from===first&&edge.to===second);
  assert.equal(fallback.kind, 'control-flow');
  assert.equal(fallback.guard, 'needs a seal');
  assert.equal(model.nodes.filter(node=>node.kind==='merge').length,1);
  for (const renderer of ['inkstick','excalidraw']) {
    const { svg, layout } = await render(example,{renderer,metadata:true});
    const p = chain.decisions.map(id=>layout.nodes.find(node=>node.node.id===id));
    assert.ok(Math.abs((p[0].y+p[0].height/2)-(p[1].y+p[1].height/2))<1);
    assert.ok(p[0].x+p[0].width<p[1].x);
    assert.deepEqual(extractDiagramMetadata(svg).model,model);
  }
});

test('nested and terminated arms keep their own merges and fallback identities', () => {
  const model = parseText([
    'start','if (Needs review?) then', 'if (Automatic?) then', ':Queue the run;',
    'else if (Assigned?) equals (claimed) then', 'stop','end if;',
    'elseif (Complete?) is (yes) then', ':Record completion;', 'endif', 'stop',
  ].join('\n'));
  const ids = model.conditionalChains.map(chain=>chain.decisions.map(id=>model.nodes.find(node=>node.id===id).label));
  assert.deepEqual(ids,[['Automatic?','Assigned?'],['Needs review?','Complete?']]);
  const finals = new Set(model.nodes.filter(node=>node.kind==='final').map(node=>node.id));
  assert.ok(model.edges.every(edge=>!finals.has(edge.from)));
  assert.ok(model.edges.some(edge=>edge.guard==='claimed'));
  assert.ok(model.edges.some(edge=>edge.guard==='false'&&edge.guardDisplay==='hidden'));
});

test('conditional captions and malformed statements keep physical source locations', () => {
  const row = '  (review (sealed)) elseif (Page\\nchecked?) then (yes)';
  const compiled = compileText('start\nif (Initial?) then\n:Check;\n!include cases.ink\nendif\nstop', {
    sourceName:'dispatch.ink',
    include:createMemoryIncludeResolver({'cases.ink':row+'\n:Record;'}),
  });
  assert.ok(compiled.ok);
  const source = compiled.sourceMap['conditionalChains.0.decisions.1'];
  assert.equal(source.file,'cases.ink');
  assert.equal(source.column,row.indexOf('elseif')+1);
  assert.equal(source.expansionTrace[0].line,4);
  const second = compiled.input.conditionalChains[0].decisions[1];
  const fallback = compiled.input.edges.findIndex(edge=>edge.to===second);
  assert.equal(compiled.sourceMap[`edges.${fallback}.guard`].column,row.indexOf('review')+1);
  const bad = compileText('start\nif (Mine?) then\nelse\n  elseif (Late?) then');
  assert.equal(bad.ok,false);
  assert.deepEqual(bad.diagnostics[0].location,{line:4,column:3});
  assert.equal(bad.diagnostics[0].code,'text-syntax');
  const missing = compileText('start\nif (Ready?)');
  assert.equal(missing.ok,false);
  assert.deepEqual(missing.diagnostics[0].expected,['then']);
});
