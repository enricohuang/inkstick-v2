import { diagram, NodeNameIndex, nodeQualifiedName } from '@inkstick/core';

const model = diagram('class')
  .package('Dispatch')
  .package('Returns')
  .class('DispatchQueue', 'Dispatch queue', { parent: 'Dispatch', qualifiedName: ['Dispatch', 'Queue'] })
  .class('ReturnsQueue', 'Returns queue', { parent: 'Returns', qualifiedName: ['Returns', 'Queue'] })
  .toJSON();

const names = new NodeNameIndex(model.nodes);
const [dispatchQueue] = names.find(['Dispatch', 'Queue']);
console.log(JSON.stringify({
  exact: { id: dispatchQueue.id, path: nodeQualifiedName(dispatchQueue) },
  shortCandidates: names.findShort('Queue').map(node => node.id),
}));
