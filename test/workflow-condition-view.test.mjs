import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render, resolveStyle } from '@inkstick/core';
import { segmentCrossesBox } from '../dist/render/orthogonal-routing.js';

const example = JSON.parse(await readFile(new URL('../examples/workflow-condition-view.json', import.meta.url), 'utf8'));
const onDiamond = (point, box) => Math.abs(Math.abs(point.x - box.x - box.width / 2) +
  Math.abs(point.y - box.y - box.height / 2) - box.width / 2) < 0.01;

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} reserves an external caption and reconnects actual guarded ends in four directions`, async () => {
    for (const direction of ['down', 'up', 'left', 'right']) {
      const model = parseModel({ ...example, direction });
      const { layout, svg } = await render(model, { renderer, metadata: true });
      assert.deepEqual(extractDiagramMetadata(svg).model, model);
      const glyph = layout.nodes.find(row => row.node.id === 'ready');
      const caption = layout.annotations.find(row => row.node === 'ready' && row.role === 'condition-caption');
      assert.ok(caption.y + caption.height < glyph.y && caption.x > glyph.x + glyph.width);
      assert.equal(glyph.width, 46);
      assert.equal(glyph.height, 46);
      assert.deepEqual(caption.lines, ['Does the shipment pass inspection?', 'Check the seal number']);
      const incident = layout.edges.filter(row => row.edge.from === 'ready' || row.edge.to === 'ready');
      assert.equal(incident.length, 3);
      for (const edge of incident) {
        assert.ok(onDiamond(edge.edge.from === 'ready' ? edge.points[0] : edge.points.at(-1), glyph), direction);
        for (let i = 1; i < edge.points.length; i++) {
          assert.ok(!segmentCrossesBox(edge.points[i - 1], edge.points[i], caption), direction);
        }
      }
      assert.deepEqual(incident.map(row => row.edge.guard), [undefined, 'seal verified', 'needs review']);
      assert.ok((svg.match(/href="https:\/\/example\.org\/inspection"/g) ?? []).length >= 2);
    }
  });
}

test('canonical condition rules select their own role and inline styles override them', async () => {
  const diagram = parseModel({ ...example, styleRules: [
    { selector: { target: 'node', kind: 'decision' }, style: { conditionStyle: 'inside' } },
  ], nodes: example.nodes.map(node => node.id === 'ready' ? { ...node, style: undefined } : node) });
  const { layout, svg } = await render(diagram);
  assert.equal(layout.annotations?.some(row => row.role === 'condition-caption') ?? false, false);
  assert.match(svg, /data-condition-view="inside"/);
  const inline = await render({ ...diagram, nodes: example.nodes });
  assert.ok(inline.layout.annotations.some(row => row.role === 'condition-caption'));
  assert.equal(resolveStyle(diagram, { target: 'node', kind: 'action' })?.conditionStyle, undefined);
});
