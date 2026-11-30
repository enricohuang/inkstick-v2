import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseDiagram, render, validate } from '@inkstick/core';

test('both styles expand graph spacing while retaining measured bodies and anchored ports', async () => {
  const canonical = diagram('class')
    .class('Dispatch', 'Dispatch', { ports: [{ id: 'sent', side: 'east', label: 'Sent' }], attributes: ['reference: Reference'] })
    .class('Receipt', 'Receipt', { attributes: ['tracking: Reference'] })
    .connect('Dispatch.sent', 'Receipt', 'dependency', { id: 'deliver', label: 'delivers' })
    .note('Check', 'Verify the delivery.', { attachment: { edge: 'deliver', position: 'left' } }).build();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const natural = (await render(canonical, { renderer })).layout;
    for (const aspectRatio of [0.5, 2]) {
      const model = { ...canonical, layoutOptions: { aspectRatio } };
      const before = JSON.stringify(model);
      const { layout } = await render(model, { renderer });
      assert.equal(JSON.stringify(model), before);
      assert.ok(Math.abs(layout.width / layout.height - aspectRatio) < 1e-9);
      assert.ok(layout.width >= natural.width && layout.height >= natural.height);
      const byId = new Map(natural.nodes.map(node => [node.node.id, node]));
      for (const node of layout.nodes) {
        const unscaled = byId.get(node.node.id);
        assert.deepEqual([node.width, node.height, node.header], [unscaled.width, unscaled.height, unscaled.header]);
      }
      const owner = layout.nodes.find(({ node }) => node.id === 'Dispatch');
      const port = owner.ports[0], tip = layout.edges[0].points[0];
      assert.ok(Math.abs(tip.x - port.x - port.width) < 1e-9);
      assert.ok(Math.abs(tip.y - port.y - port.height / 2) < 1e-9);
      const path = layout.edges[0].points;
      const axes = points => points.slice(1).map((point, i) => [point.x === points[i].x, point.y === points[i].y]);
      assert.deepEqual(axes(path), axes(natural.edges[0].points));
      assert.deepEqual(layout.noteLinks[0].points[0], layout.noteAnchors[0].point);
    }
  }
});

test('nested frames expand with their contents and a single body keeps its proportions', async () => {
  const model = JSON.parse(await readFile(new URL('../examples/wide-graph-layout.json', import.meta.url), 'utf8'));
  const normal = (await render({ ...model, layoutOptions: undefined })).layout;
  const wide = (await render(model)).layout;
  assert.ok(wide.width > normal.width);
  const frame = wide.nodes.find(({ node }) => node.id === 'Transport');
  const originalFrame = normal.nodes.find(({ node }) => node.id === 'Transport');
  assert.ok(frame.width > originalFrame.width);
  for (const child of wide.nodes.filter(({ node }) => node.parent === 'Transport')) {
    assert.ok(child.x >= frame.x && child.x + child.width <= frame.x + frame.width + 1e-9);
    assert.ok(child.y >= frame.y && child.y + child.height <= frame.y + frame.height + 1e-9);
  }
  const one = diagram('class').class('Dispatch');
  const natural = (await render(one)).layout;
  const shaped = one.aspectRatio(16, 9).build();
  assert.equal(parseDiagram(shaped).layoutOptions.aspectRatio, 16 / 9);
  const same = (await render(shaped)).layout;
  assert.deepEqual([same.width, same.height], [natural.width, natural.height]);
  for (const aspectRatio of [0, -1, Infinity]) assert.equal(validate({ ...model, layoutOptions: { aspectRatio } }).ok, false);
});
