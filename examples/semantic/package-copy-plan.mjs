import { pathToFileURL } from 'node:url';
import { expandPackageMergeTree } from '@inkstick/core';

export function parcelCopyGraph() {
  const nodes = new Map([
    ['Shipped', { metatype: 'Package', name: 'Shipped', children: [['packagedElement', 'Order']], merges: ['Tracking'] }],
    ['Tracking', { metatype: 'Package', name: 'Tracking', children: [['packagedElement', 'TrackedOrder']], merges: [] }],
    ['Order', { metatype: 'Class', name: 'Order', children: [['ownedAttribute', 'Destination']], merges: [] }],
    ['TrackedOrder', { metatype: 'Class', name: 'Order', children: [['ownedAttribute', 'TrackingNumber']], merges: [] }],
    ['Destination', { metatype: 'Property', name: 'destination', children: [], merges: [] }],
    ['TrackingNumber', { metatype: 'Property', name: 'tracking number', children: [], merges: [] }],
  ]);
  return {
    node(id) {
      const node = nodes.get(id);
      if (!node) throw new Error('Unknown node ' + id);
      return { ...node, id, children: node.children.map(([role, target]) => ({ role, target })) };
    },
    matchKey(node) { return node.name === undefined ? undefined : JSON.stringify([node.metatype, node.name]); },
    combine() { return []; },
    spend() {},
    issue(code, id, related) { return Object.assign(new Error(code), { id, related }); },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = expandPackageMergeTree(parcelCopyGraph(), 'Shipped');
  console.log(JSON.stringify(plan, null, 2));
}
