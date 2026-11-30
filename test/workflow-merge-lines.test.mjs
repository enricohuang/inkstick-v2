import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render, resolveStyle } from '@inkstick/core';
import { segmentCrossesBox } from '../dist/render/orthogonal-routing.js';

const example = JSON.parse(await readFile(new URL('../examples/workflow-merge-line.json', import.meta.url), 'utf8'));
const mergeOf = layout => layout.nodes.find(row => row.node.id === 'continue');

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} convergence strokes transpose and receive actual flows beside their caption`, async () => {
    for (const direction of ['down', 'up', 'left', 'right']) {
      const vertical = direction === 'left' || direction === 'right';
      for (const mergeStyle of ['hline', 'wire']) {
        const nodes = example.nodes.map(node => node.id === 'continue' ? { ...node, style: { mergeStyle } } : node);
        const model = parseModel({ ...example, nodes, direction });
        const { layout, svg } = await render(model, { renderer, metadata: true });
        assert.deepEqual(extractDiagramMetadata(svg).model, model);
        const merge = mergeOf(layout);
        assert.equal(vertical ? merge.width : merge.height, 2);
        const label = layout.annotations.find(row => row.node === 'continue');
        assert.ok(label.y > merge.y + merge.height);
        const paths = layout.edges.filter(row => row.edge.from === 'continue' || row.edge.to === 'continue');
        assert.equal(paths.length, 3);
        for (const route of paths) {
          const contact = route.edge.from === 'continue' ? route.points[0] : route.points.at(-1);
          const actual = vertical ? contact.x : contact.y;
          const center = vertical ? merge.x + merge.width / 2 : merge.y + merge.height / 2;
          assert.ok(Math.abs(actual - center) < 0.01);
          for (let i = 1; i < route.points.length; i++)
            assert.ok(!segmentCrossesBox(route.points[i - 1], route.points[i], label), direction);
        }
        assert.match(svg, new RegExp(`data-condition-view="${mergeStyle}"`));
        if (mergeStyle === 'wire') assert.equal(merge.wirePaint.color.toLowerCase(), '#315479');
      }
    }
  });
}

test('an explicit diamond overrides the predicate shape and a wire keeps inline stroke precedence', async () => {
  const wire = await render({ ...example, nodes: example.nodes.map(node => node.id === 'continue'
    ? { ...node, style: { mergeStyle: 'wire', color: 'navy', width: 3 } } : node) });
  assert.equal(mergeOf(wire.layout).wirePaint.color, 'navy');
  assert.equal(mergeOf(wire.layout).wirePaint.width, 3);
  const diamond = await render({ ...example, nodes: example.nodes.map(node => node.id === 'continue'
    ? { ...node, style: { mergeStyle: 'diamond', conditionStyle: 'inside' } } : node) });
  assert.ok(diamond.layout.annotations.every(row => row.node !== 'continue'));
  assert.match(diamond.svg, /data-node="continue"[^>]+data-condition-view="inside-diamond"/);
  const model = parseModel({ ...example, styleRules: [{ selector: { target: 'node', id: 'continue' }, style: { mergeStyle: 'hline' } }] });
  assert.equal(resolveStyle(model, { target: 'node', id: 'continue', kind: 'merge' }).mergeStyle, 'hline');
  assert.equal(resolveStyle(model, { target: 'node', id: 'continue', kind: 'action' })?.mergeStyle, undefined);
});
