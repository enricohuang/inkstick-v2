import assert from 'node:assert/strict';
import test from 'node:test';
import { combinePackageMergeCopyNodes, expandPackageMergeTree } from '@inkstick/core';
import { parcelCopyGraph } from '../examples/semantic/package-copy-plan.mjs';

test('a contextual copy plan combines real source origins in stable receiving order', () => {
  const graph = parcelCopyGraph();
  const plan = expandPackageMergeTree(graph, 'Shipped');
  assert.deepEqual(plan.origins, ['Shipped', 'Tracking']);
  assert.equal(plan.children.length, 1);
  const order = plan.children[0].node;
  assert.deepEqual(order.origins, ['Order', 'TrackedOrder']);
  assert.deepEqual(order.children.map(item => item.node.name), ['destination', 'tracking number']);
  assert.ok(Object.isFrozen(order.children));
  assert.deepEqual(graph.node('Shipped').children.map(item => item.target), ['Order']);
});

test('physical identity coalesces without calling metatype synthesis', () => {
  const graph = parcelCopyGraph();
  const plan = expandPackageMergeTree(graph, 'Order');
  assert.equal(combinePackageMergeCopyNodes({
    ...graph, combine() { throw new Error('unexpected transformation'); },
  }, plan, plan), plan);
});

test('synthesized owned roles are excluded on both sides', () => {
  const graph = parcelCopyGraph();
  const plan = expandPackageMergeTree({
    ...graph,
    combine(a, b) { return a.metatype === 'Class' ? ['ownedAttribute'] : []; },
  }, 'Shipped');
  assert.deepEqual(plan.children[0].node.children, []);
});

test('ambiguous matches fail with both qualified candidate origins', () => {
  const graph = parcelCopyGraph();
  const order = expandPackageMergeTree(graph, 'Order');
  const tracked = expandPackageMergeTree(graph, 'TrackedOrder');
  const root = {
    metatype: 'Package', origins: ['Receiving'],
    children: [order, { ...order, origins: ['Second::Order'] }].map(node => ({ role: 'packagedElement', node })),
  };
  const merged = { metatype: 'Package', origins: ['Increment'], children: [{ role: 'packagedElement', node: tracked }] };
  assert.throws(() => combinePackageMergeCopyNodes(graph, root, merged), error =>
    error.message === 'package-merge-ambiguous-match' && error.related.join(',') === 'Order,Second::Order');
});

test('matching nodes from different ownership roles refuse a combined result', () => {
  const graph = parcelCopyGraph();
  const a = expandPackageMergeTree(graph, 'Shipped');
  const b = expandPackageMergeTree(graph, 'Tracking');
  const input = { ...b, children: [{ ...b.children[0], role: 'different' }] };
  assert.throws(() => combinePackageMergeCopyNodes(graph, a, input), /package-merge-ownership-role-conflict/);
});

test('active source cycles and adapter work limits prevent partial publication', () => {
  const graph = parcelCopyGraph();
  assert.throws(() => expandPackageMergeTree({
    ...graph,
    node(id) {
      const node = graph.node(id);
      return id === 'Tracking' ? { ...node, merges: ['Shipped'] } : node;
    },
  }, 'Shipped'), /package-merge-expansion-cycle/);
  let remaining = 2;
  assert.throws(() => expandPackageMergeTree({
    ...graph, spend() { if (--remaining < 0) throw new Error('adapter budget'); },
  }, 'Shipped'), /adapter budget/);
});
