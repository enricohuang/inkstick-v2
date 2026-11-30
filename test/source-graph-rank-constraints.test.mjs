import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

test('compact norank carries color and a visible return route along ranked hidden guides', async () => {
  const source = await readFile(new URL('../examples/source-graph-rank-constraints.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  const [first, second, returned] = result.input.edges;
  assert.ok(first.style.hidden && second.style.hidden);
  assert.deepEqual([returned.from, returned.to, returned.kind, returned.rankConstraint],
    ['Archive','Receive','directed-association',false]);
  assert.deepEqual(returned.style,{ color:'#006400', line:'dashed' });
  const line = source.split('\n')[6];
  assert.deepEqual(result.sourceMap['edges.2.rankConstraint'],{line:7,column:line.indexOf('norank')+1});
  for (const renderer of ['inkstick','excalidraw']) {
    const { svg, layout } = await render(result.input,{renderer});
    const placed = new Map(layout.nodes.map(n=>[n.node.id,n]));
    assert.ok(placed.get('Receive').y<placed.get('Review').y&&placed.get('Review').y<placed.get('Archive').y);
    assert.ok(svg.includes('request revision'));
  }
});

test('compact ranking options map repeated tokens and preserve State arrow paint and adornments', () => {
  const state = compileText('state A\nstate B\nA x-[Norank,#blue,norank]->o B');
  assert.equal(state.ok,true);
  const [edge] = state.input.edges;
  assert.deepEqual([edge.rankConstraint,edge.style.color,edge.sourceDecoration,edge.targetDecoration],
    [false,'#0000ff','circled-cross','circle']);
  assert.equal(state.sourceMap['edges.0.rankConstraint'].column,19);
  const diagnostic = compileText('class A\nclass B\nA -[ norank ]-> B').diagnostics[0];
  assert.equal(diagnostic.code,'text-syntax');
  assert.deepEqual(diagnostic.location,{line:3,column:6});
});
