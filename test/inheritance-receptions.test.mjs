import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, validate } from '@inkstick/core';
import { inheritanceBranch } from '../dist/render/inheritance-receptions.js';
import { segmentCrossesBox } from '../dist/render/orthogonal-routing.js';

test('one shared head retains complete semantic routes in either direction and both renderers', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/inheritance-receptions.json', import.meta.url), 'utf8'));
  const snapshot = JSON.stringify(source);
  for (const renderer of ['inkstick', 'excalidraw']) {
    for (const edgeRouting of ['orthogonal', 'polyline', 'spline']) {
      const model = {
        ...source, direction: 'right',
        layoutOptions: { ...source.layoutOptions, edgeRouting },
      };
      const { layout, svg } = await render(model, { renderer });
      const [group] = layout.inheritanceGroups;
      assert.equal(group.parent, 'Delivery');
      assert.deepEqual(group.members, [{ edgeIndex: 0, end: 'target' }, { edgeIndex: 1, end: 'target' }]);
      for (const { edgeIndex } of group.members) {
        const placed = layout.edges[edgeIndex];
        const branch = inheritanceBranch(placed, group);
        assert.deepEqual(placed.points.at(-1), group.tip);
        assert.deepEqual(branch.at(-1), group.junction);
        const other = layout.nodes.filter(node => node.node.id !== placed.edge.from);
        assert.ok(branch.slice(1).every((point, i) => other.every(node => !segmentCrossesBox(branch[i], point, node))));
      }
      assert.equal((svg.match(/data-inheritance-parent="Delivery"/g) ?? []).length, 1);
      assert.equal((svg.match(/data-inheritance-branch="0"/g) ?? []).length, 2);
      assert.equal(layout.edges[2].inheritanceGroup, undefined);
      const disabled = await render({ ...model, layoutOptions: { groupInheritance: 3, edgeRouting } }, { renderer });
      assert.equal(disabled.layout.inheritanceGroups, undefined);
      assert.deepEqual(layout.edges.map(({ edge }) => edge), disabled.layout.edges.map(({ edge }) => edge));
    }
  }
  assert.equal(JSON.stringify(source), snapshot);
});

test('grouping counts hidden shafts and honors reverse triangular ends and fixed contacts', async () => {
  const delivery = diagram('class').groupInheritance().class('Service').class('Gateway').class('Logger')
    .connect('Service', 'Gateway', 'view-connection', {
      id: 'gate', endNotation: { source: 'generalization' }, style: { hidden: true },
    })
    .connect('Service', 'Logger', 'view-connection', { id: 'log', endNotation: { source: 'generalization' } }).build();
  const result = await render(delivery);
  const [group] = result.layout.inheritanceGroups;
  assert.deepEqual(group.members, [{ edgeIndex: 0, end: 'source' }, { edgeIndex: 1, end: 'source' }]);
  assert.deepEqual(result.layout.edges[0].points[0], group.tip);
  assert.deepEqual(inheritanceBranch(result.layout.edges[1], group)[0], group.junction);
  assert.equal(result.svg.includes('data-edge="gate"'), false);
  assert.ok(result.svg.includes('data-inheritance-edges="gate log"'));
  const fixed = diagram('class').groupInheritance().class('Service').class('Gateway').class('Logger')
    .inherit('Gateway', 'Service', { style: { parallel: { shafts: [{ color: '#305080' }, { color: '#854676' }] } } })
    .inherit('Logger', 'Service').build();
  assert.equal((await render(fixed)).layout.inheritanceGroups, undefined);
  assert.equal(validate({ ...delivery, layoutOptions: { groupInheritance: 0 } }).ok, false);
});
