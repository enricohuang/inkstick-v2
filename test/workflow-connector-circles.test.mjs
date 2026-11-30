import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-connector-circles.json', import.meta.url), 'utf8'));

test('each renderer fits a measured connector circle and routes to its outline', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    for (const direction of ['down', 'right']) {
      const { svg, layout } = await render({ ...example, direction }, { renderer, metadata: true });
      const connector = layout.nodes.find(node => node.node.id === 'handoff');
      const radius = connector.width / 2;
      assert.equal(connector.width, connector.height);
      for (const { points, edge } of layout.edges) {
        const contact = edge.to === 'handoff' ? points.at(-1) : points[0];
        assert.ok(Math.abs(Math.hypot(contact.x - connector.x - radius, contact.y - connector.y - radius) - radius) < 0.01);
      }
      assert.match(svg, /data-workflow-shape="flow-connector"/);
      assert.match(svg, />A<\/text>/);
      assert.equal(layout.annotations.filter(note => note.role === 'control-specification').length, 1);
      assert.equal(extractDiagramMetadata(svg).model.nodes[1].label, 'A');
      const expanded = await render({ ...example, nodes: example.nodes.map(node => node.id === 'handoff'
        ? { ...node, label: 'Shared handoff marker' } : node) }, { renderer });
      assert.ok(expanded.layout.nodes.find(node => node.node.id === 'handoff').width > connector.width);
    }
  }
});

test('a workflow connector retains its builder caption and rejects member compartments', () => {
  assert.equal(diagram("activity").node('flow-connector', 'marker', 'R').build().nodes[0].label, 'R');
  const invalid = validateModel({ type: 'activity', nodes: [{ id: 'marker', kind: 'flow-connector', body: ['detail'] }] });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.diagnostics.some(diagnostic => diagnostic.code === 'flow-control-compartment' && diagnostic.path === 'nodes.0'));
});
