import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { activityShapes, activityStereotypeShapes, activityViewShape, extractDiagramMetadata, parseModel, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-stencil-palette.json', import.meta.url)));
const markers = svg => [...svg.matchAll(/data-activity-shape="([^"]+)"/g)].map(match => match[1]);

test('the canonical catalogue keeps fifteen symbols on ordinary workflow vertices', async () => {
  assert.equal(activityShapes.length, 15);
  assert.equal(activityStereotypeShapes.length, 13);
  for (const type of ['activity', 'flowchart', 'interaction-overview']) {
    const kind = type === 'flowchart' ? 'process' : 'action';
    const nodes = activityShapes.map(activityShape => ({
      id: activityShape, label: activityShape, kind, activityShape,
    }));
    const edges = nodes.slice(1).map((node, index) => ({
      from: nodes[index].id, to: node.id, kind: 'control-flow',
    }));
    const diagram = { type, nodes, edges, direction: 'right', seed: 71 };
    const output = await render(diagram, { metadata: true });
    assert.deepEqual(markers(output.svg).sort(), [...activityShapes].sort());
    assert.deepEqual(extractDiagramMetadata(output.svg).model, parseModel(diagram));
    assert.equal(output.layout.edges.length, edges.length);
    assert.ok(output.layout.nodes.every(({ node }) => !node.actionType));
    assert.ok(output.layout.edges.every(({ points }) => points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))));
  }
});

test('open stencils receive vertical shafts on a visible horn and icons reserve only caption geometry', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(example, { renderer });
    const scan = layout.nodes.find(({ node }) => node.id === 'scan');
    const entry = layout.edges.find(({ edge }) => edge.to === 'scan').points.at(-1);
    const exit = layout.edges.find(({ edge }) => edge.from === 'scan').points[0];
    for (const { x } of [entry, exit]) assert.ok(Math.abs(x - (scan.x + 10)) <= 1e-6 ||
      Math.abs(x - (scan.x + scan.width - 10)) <= 1e-6);
    const icon = layout.nodes.find(({ node }) => node.id === 'done');
    assert.ok(icon.width < scan.width);
    assert.ok(svg.includes('data-activity-shape="icon"'));
    assert.ok(svg.includes('data-activity-shape="continuous"'));
    assert.ok(svg.includes('#d3ebe9'));
  }
});

test('workflow stencils keep the native edition and semantic Action specialization distinct', () => {
  assert.equal(activityViewShape({ kind: 'process', activityShape: 'load' }), 'load');
  const legacy = { type: 'activity', umlVersion: '1.5', nodes: [{ id: 'a', kind: 'action', label: 'Prepare ships', activityShape: 'load' }] };
  assert.equal(validateModel(legacy).ok, true);
  const owner = validateModel({ type: 'class', nodes: [{ id: 'a', kind: 'class', activityShape: 'save' }] });
  assert.ok(owner.diagnostics.some(item => item.code === 'activity-shape-owner'));
  const combo = validateModel({ type: 'activity', nodes: [
    { id: 'a', kind: 'action', actionType: 'send-signal', activityShape: 'octagon' },
  ] });
  assert.ok(combo.diagnostics.some(item => item.code === 'action-type-shape'));
});
