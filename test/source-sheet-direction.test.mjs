import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, layoutGraph, parseText } from '@inkstick/core';

const body = 'class Ramp\nclass Bay\nRamp --> Bay : Check';

test('a sheet direction changes geometry and preserves the same semantic relation', async () => {
  for (const renderer of ['inkstick','excalidraw']) {
    const right = parseText('left to right direction\n' + body);
    const down = parseText('top to bottom direction\n' + body);
    const [horizontal, vertical] = await Promise.all([layoutGraph(right,{renderer}), layoutGraph(down,{renderer})]);
    assert.ok(horizontal.nodes[0].x < horizontal.nodes[1].x);
    assert.ok(vertical.nodes[0].y < vertical.nodes[1].y);
    assert.deepEqual(horizontal.edges.map(({edge})=>[edge.kind,edge.from,edge.to]),
      vertical.edges.map(({edge})=>[edge.kind,edge.from,edge.to]));
  }
});

test('the final source orientation transposes the explicit route axis once', async () => {
  const source = 'top to bottom direction\nclass Ramp\nclass Bay\nRamp -left-> Bay\n!include orient.iuml';
  const include = createMemoryIncludeResolver({ 'orient.iuml': 'left to right direction' });
  const result = await compileTextAsync(source, { include });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual([result.input.direction, result.input.edges[0].layout.direction], ['right','up']);
  assert.equal(result.sourceMap.direction.file, 'orient.iuml');
  assert.deepEqual([result.input.edges[0].from,result.input.edges[0].to], ['Ramp','Bay']);
});

test('a Class member containing direction words remains literal', () => {
  const result = compileText('top to bottom direction\nclass Ramp {\nleft to right direction\n}\nclass Bay\nRamp -- Bay');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.direction, 'down');
  assert.ok(result.input.nodes[0].body.includes('left to right direction') ||
    result.input.nodes[0].attributes.includes('left to right direction'));
  assert.equal(result.sourceMap.direction.line, 1);
});
