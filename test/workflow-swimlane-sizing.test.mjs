import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-swimlane-sizing.json', import.meta.url), 'utf8'));
const laneExtents = (layout, axis) => layout.nodes.filter(row => row.lane).map(row => row[axis]);
const childSizing = layout => layout.nodes.filter(row => !row.lane).map(({ node, width, height }) => [node.id, node.parent, width, height]);

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} applies equal lanes and numeric floors after measuring content in all directions`, async () => {
    for (const direction of ['right', 'left', 'down', 'up']) {
      const axis = direction === 'left' || direction === 'right' ? 'height' : 'width';
      const natural = await render({ ...example, direction, layoutOptions: undefined }, { renderer });
      const equal = await render({ ...example, direction }, { renderer, metadata: true });
      const widest = Math.max(...laneExtents(natural.layout, axis));
      assert.deepEqual(laneExtents(equal.layout, axis), [widest, widest]);
      assert.deepEqual(childSizing(equal.layout), childSizing(natural.layout));
      const floor = widest + 137.5;
      const minimum = await render({ ...example, direction, layoutOptions: { swimlaneWidth: floor } }, { renderer });
      assert.deepEqual(laneExtents(minimum.layout, axis), [floor, floor]);
      assert.deepEqual(equal.layout.edges.map(({ edge }) => [edge.from, edge.to]), example.edges.map(edge => [edge.from, edge.to]));
      assert.equal(extractDiagramMetadata(equal.svg).model.layoutOptions.swimlaneWidth, 'same');
    }
  });
}

test('builder sizing is strict and a virtual single lane omits the frame minimum', async () => {
  const model = diagram('activity', { layoutOptions: { swimlaneFrames: 'multiple', swimlaneWidth: 1200 } })
    .swimlane('dispatch', 'Dispatch desk').within('dispatch', lane => lane.action('report', 'File receipt')).build();
  const { width, svg } = await render(model);
  assert.ok(width < 1200);
  assert.ok(!svg.includes('data-lane-axis'));
  const bad = validateModel({ ...example, layoutOptions: { swimlaneWidth: -1 } });
  assert.equal(bad.ok, false);
  const structural = validateModel({ type: 'class', nodes: [{ id: 'item', kind: 'class' }], layoutOptions: { swimlaneWidth: 'same' } });
  assert.ok(structural.diagnostics.some(row => row.code === 'swimlane-layout' && row.path === 'layoutOptions.swimlaneWidth'));
});
