import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/composite-ports.json', import.meta.url), 'utf8'));

test('Port endpoint identity is owner-local and builder ports use the shared east default', () => {
  const model = diagram('composite-structure').part('Scanner', 'scanner: Laser', { ports: [{ id: 'data' }] })
    .part('Printer', 'printer: Ink', { ports: [{ id: 'data', side: 'west' }] }).connect('Scanner.data', 'Printer.data').build();
  assert.deepEqual(model.nodes.map(node => node.ports[0].side), ['east', 'west']);
  assert.deepEqual(model.edges[0], { from: 'Scanner.data', to: 'Printer.data', kind: 'connector' });
  assert.deepEqual(model, parseModel(model));
});

test('duplicate, unknown and disallowed ports report their model paths', () => {
  const result = validateModel({ type: 'composite-structure', nodes: [
    { id: 'Part', kind: 'part', ports: [{ id: 'entry' }, { id: 'entry' }] },
    { id: 'Contract', kind: 'interface', ports: [{ id: 'unsupported' }] },
  ], edges: [{ from: 'Part.absent', to: 'Missing.entry', kind: 'connector' }] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['duplicate-port', 'nodes.0.ports.1.id'], ['invalid-port-owner', 'nodes.1.ports'],
    ['unknown-port', 'edges.0.from'], ['unknown-endpoint', 'edges.0.to'],
  ]);
});

test('classifier realization and inheritance require whole-element endpoints', () => {
  const result = validateModel({ type: 'class', nodes: [
    { id: 'Parcel', kind: 'class', ports: [{ id: 'data' }] },
    { id: 'Recorded', kind: 'class' },
  ], edges: [
    { from: 'Parcel.data', to: 'Recorded', kind: 'realization' },
    { from: 'Parcel.data', to: 'Recorded', kind: 'generalization' },
  ] });
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['realization-endpoint', 'classifier-endpoint']);
});

for (const renderer of rendererNames) test(`Port routes attach to the square on the authored side in ${renderer}`, async () => {
  const { svg, layout } = await render(input, { renderer });
  assert.ok(svg.includes('data-port-owner="Sort" data-port="input"'));
  assert.ok(svg.includes('>parcel intake</text>'));
  for (const node of layout.nodes) for (const port of node.ports) {
    assert.equal(port.x + port.width / 2, port.side === 'west' ? node.x : node.x + node.width);
    assert.ok(port.y >= node.y && port.y + port.height <= node.y + node.height);
    if (port.caption) {
      assert.ok(port.caption.x >= 0 && port.caption.x + port.caption.width <= layout.width);
      assert.ok(port.caption.y >= 0 && port.caption.y + port.caption.height <= layout.height);
    }
  }
  for (const { edge, points } of layout.edges) {
    for (const [end, point] of [[edge.from, points[0]], [edge.to, points.at(-1)]]) {
      const [id, portId] = end.split('.');
      const port = layout.nodes.find(node => node.node.id === id).ports.find(item => item.id === portId);
      assert.ok(point.x >= port.x && point.x <= port.x + port.width);
      assert.ok(point.y >= port.y && point.y <= port.y + port.height);
    }
  }
});

test('ports on the west of a UML1 component attach at its visible body boundary', async () => {
  const model = diagram('component', { direction: 'right' }).component('Sender')
    .component('Worker', 'Worker', { style: { componentStyle: 'uml1' }, ports: [{ id: 'work', side: 'west' }] })
    .connect('Sender', 'Worker.work', 'connector').build();
  const { layout } = await render(model);
  const worker = layout.nodes[1];
  assert.equal(worker.ports[0].x + worker.ports[0].width / 2, worker.x + 18);
  assert.equal(layout.edges[0].points.at(-1).x, worker.ports[0].x);
});
