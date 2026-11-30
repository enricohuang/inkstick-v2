import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, extractDiagramMetadata, render } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/balanced-interface-captions.json', import.meta.url)));

test('balanced ball and socket captions share measured glyph centers with connector receptions', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const plain = await render({ ...fixture, layoutOptions: undefined }, { renderer });
    const balanced = await render(fixture, { renderer, metadata: true });
    for (const [id, relationship, end] of [['Update', 'Publish', -1], ['Lookup', 'LookupRequest', 0]]) {
      const before = plain.layout.nodes.find(({ node }) => node.id === id);
      const after = balanced.layout.nodes.find(({ node }) => node.id === id);
      assert.ok(after.interfaceLabelTop > 0 && after.height > before.height);
      const tip = balanced.layout.edges.find(({ edge }) => edge.id === relationship).points.at(end);
      const center = { x: after.x + after.width / 2, y: after.y + after.height / 2 };
      assert.ok(Math.abs(Math.hypot(tip.x - center.x, tip.y - center.y) - 12) < 1e-6);
    }
    const model = extractDiagramMetadata(balanced.svg).model;
    assert.deepEqual(model.edges.map(({ from, to, kind }) => [from, to, kind]),
      fixture.edges.map(({ from, to, kind }) => [from, to, kind]));
    assert.equal(model.layoutOptions.balanceInterfaceLabels, true);
  }
});

test('compact Class and Description symbols can opt in while false reproduces the default', async () => {
  const structured = diagram('class')
    .class('Client')
    .interface('Contract', 'Contract\nPublished operations', { interfaceNotation: 'circle' })
    .connect('Client', 'Contract', 'realization');
  const ordinary = structured.build();
  const balanced = structured.balanceInterfaceLabels().build();
  const plain = await render(ordinary);
  assert.equal((await render({ ...ordinary, layoutOptions: { balanceInterfaceLabels: false } })).svg, plain.svg);
  assert.ok((await render(balanced)).layout.nodes[1].interfaceLabelTop > 0);

  const description = {
    type: 'deployment', direction: 'down', layoutOptions: { balanceInterfaceLabels: true },
    nodes: [{ id: 'Warehouse', kind: 'device' }, { id: 'Inventory', kind: 'group', descriptionShape: 'circle', label: 'Inventory\nRevision' }],
    edges: [{ from: 'Warehouse', to: 'Inventory', kind: 'view-connection' }],
  };
  const { layout } = await render(description);
  const circle = layout.nodes[1], tip = layout.edges[0].points.at(-1);
  assert.ok(circle.interfaceLabelTop > 0);
  assert.ok(Math.abs(Math.hypot(tip.x - circle.x - circle.width / 2, tip.y - circle.y - circle.height / 2) - 16) < 1e-6);
});
