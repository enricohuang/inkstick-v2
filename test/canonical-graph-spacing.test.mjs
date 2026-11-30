import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, GraphLayoutOptionsSchema, layoutGraph, parseDiagram } from '@inkstick/core';

const sample = layoutOptions => diagram('class', { direction: 'right', layoutOptions })
  .class('Depot').class('Ramp').class('Gate')
  .associate('Depot', 'Ramp').associate('Depot', 'Gate').build();

test('logical node and rank spacing move different graph axes', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const baseline = await layoutGraph(sample({ nodeSpacing: 12, rankSpacing: 20 }), { renderer });
    const rank = await layoutGraph(sample({ nodeSpacing: 12, rankSpacing: 200 }), { renderer });
    const sibling = await layoutGraph(sample({ nodeSpacing: 150, rankSpacing: 20 }), { renderer });
    assert.ok(rank.width > baseline.width + 100);
    assert.ok(sibling.height > baseline.height + 100);
    for (const result of [baseline, rank, sibling])
      assert.deepEqual(result.edges.map(({ edge }) => [edge.from, edge.to]), [['Depot','Ramp'],['Depot','Gate']]);
  }
});

test('zero and omitted options are separate and negative values are refused', () => {
  assert.deepEqual(GraphLayoutOptionsSchema.parse({ nodeSpacing: 0, rankSpacing: 0 }), { nodeSpacing: 0, rankSpacing: 0 });
  assert.equal(GraphLayoutOptionsSchema.safeParse({ rankSpacing: -1 }).success, false);
  const model = parseDiagram(JSON.parse(JSON.stringify(sample({ nodeSpacing: 0, rankSpacing: 50 }))));
  assert.deepEqual(model.layoutOptions, { nodeSpacing: 0, rankSpacing: 50 });
  assert.equal(sample(undefined).layoutOptions, undefined);
});
