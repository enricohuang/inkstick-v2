import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, render } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-partition-groups.json', import.meta.url), 'utf8'));
const inside = (box, scope) => box.x >= scope.x - 0.01 && box.y >= scope.y - 0.01 &&
  box.x + box.width <= scope.x + scope.width + 0.01 && box.y + box.height <= scope.y + scope.height + 0.01;

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} aligns nested partition bands and preserves real crossing contacts in four directions`, async () => {
    for (const direction of ['down', 'up', 'left', 'right']) {
      const columns = direction === 'down' || direction === 'up';
      const axis = columns ? 'y' : 'x';
      const span = columns ? 'height' : 'width';
      const sign = direction === 'up' || direction === 'left' ? -1 : 1;
      const input = { ...example, direction, edges: example.edges.map(edge => ({ ...edge, label: 'complete inspection' })) };
      const { layout, svg } = await render(input, { renderer, metadata: true });
      const byId = new Map(layout.nodes.map(node => [node.node.id, node]));
      for (const [first, second] of [['inspection', 'inspection-archive'], ['checks-intake', 'checks-archive']]) {
        assert.equal(byId.get(first)[axis], byId.get(second)[axis]);
        assert.equal(byId.get(first)[span], byId.get(second)[span]);
      }
      for (const [child, owner] of [['checks-archive', 'inspection-archive'], ['checks-intake', 'inspection'],
        ['receive', 'checks-intake'], ['file', 'checks-archive'], ['inspection', 'intake'], ['inspection-archive', 'archive']])
        assert.ok(inside(byId.get(child), byId.get(owner)), child);
      const [route] = layout.edges;
      const source = byId.get('receive'), target = byId.get('file');
      assert.ok((target[axis] - source[axis]) * sign > 0);
      assert.ok(Math.abs(route.points[0][axis] - source[axis] - (sign > 0 ? source[span] : 0)) < 0.01);
      assert.ok(Math.abs(route.points.at(-1)[axis] - target[axis] - (sign < 0 ? target[span] : 0)) < 0.01);
      assert.equal(route.labels[0].lines.join(' '), 'complete inspection');
      assert.deepEqual(extractDiagramMetadata(svg).model.partitionGroups, example.partitionGroups);
    }
  });
}

test('outer lane sizing and removing an entire lane leave shared band memberships well formed', async () => {
  const sized = { ...example, layoutOptions: { swimlaneWidth: 'same' } };
  const { layout } = await render(sized);
  const lanes = layout.nodes.filter(row => row.lane);
  assert.equal(lanes[0].width, lanes[1].width);
  const selected = await render({ ...sized, viewRules: [{ action: 'remove', selector: { kind: 'id', value: 'archive' } }] });
  assert.ok(selected.layout.nodes.some(row => row.node.id === 'checks-intake'));
  assert.ok(selected.layout.nodes.every(row => row.node.id !== 'archive' && row.node.id !== 'checks-archive'));
  assert.equal(selected.layout.edges.length, 0);
});
