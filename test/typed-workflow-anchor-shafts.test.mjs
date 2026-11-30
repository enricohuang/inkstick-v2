import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render, renderText } from '@inkstick/core';

const model = parseModel(JSON.parse(await readFile(new URL('../examples/typed-workflow-anchor-shafts.json', import.meta.url))));
const flowGroups = svg => [...svg.matchAll(/<g[^>]*data-flow-view="flow-anchor"[^>]*>/g)].map(match => match[0]);
const orderedEnds = layout => layout.edges.filter(({ derived }) => derived === 'flow-anchor').map(({ edge }) => [edge.from, edge.to]);
const centers = layout => new Map(layout.flowAnchors.map(({ anchor, x, y }) => [anchor.id, { x, y }]));

test('two empty positions split an ObjectFlow and preserve its typed canonical edge and real glyphs', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.deepEqual(orderedEnds(layout), [['inspect', 'intake'], ['intake', 'storage'], ['storage', 'record']]);
    const group = flowGroups(svg);
    assert.equal(group.length, 3);
    assert.equal(group.filter(row => row.includes('data-source-marker="half-open-clockwise"')).length, 1);
    assert.equal(group.filter(row => row.includes('data-target-marker="arrow-filled"')).length, 1);
    assert.equal(group.filter(row => row.includes('data-semantic-edge="file"')).length, 1);
    assert.equal(group.filter(row => row.includes('data-target-marker="none"')).length, 2);
    assert.equal(layout.edges.filter(row => row.edge.label === 'File evidence').length, 1);
    const points = centers(layout);
    for (const { edge, derived, points: route } of layout.edges) {
      if (derived !== 'flow-anchor') continue;
      if (points.has(edge.from)) assert.deepEqual(route[0], points.get(edge.from));
      if (points.has(edge.to)) assert.deepEqual(route.at(-1), points.get(edge.to));
    }
  }
  const terminal = await renderText(model);
  assert.match(terminal.text, /File evidence/);
  assert.match(terminal.text, /Inspection record/);
});

test('a shared landing remains visible when just one incoming semantic flow is hidden', async () => {
  const input = {
    ...model,
    nodes: [...model.nodes, { id: 'alternation', kind: 'action', label: 'Review manually' }],
    edges: [...model.edges, { id: 'manual', from: 'alternation', to: 'record', kind: 'object-flow' }],
    flowAnchors: [{ id: 'intake', after: ['inspect', 'alternation'], before: 'record' }],
  };
  const both = await render(input);
  assert.equal(flowGroups(both.svg).length, 3);
  const viewRules = [{ action: 'hide', selector: { kind: 'id', value: 'inspect' } }];
  const visible = await render({ ...input, viewRules }, { metadata: true });
  const groups = flowGroups(visible.svg);
  assert.equal(groups.length, 2);
  assert.ok(groups.some(attrs => attrs.includes('data-semantic-edge="manual"')));
  assert.ok(groups.some(attrs => attrs.includes('data-target-marker="arrow-filled"')));
  assert.ok(groups.every(attrs => !attrs.includes('data-semantic-edge="file"')));
  assert.equal(extractDiagramMetadata(visible.svg).model.edges.length, 3);
});
