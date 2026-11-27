import { relationKinds, type GraphType, type NodeKind, type RelationKind } from './model.js';

export interface Notation {
  nodes: readonly NodeKind[];
  edges: readonly RelationKind[];
  direction: 'right' | 'down';
}

export const notation: Record<GraphType, Notation> = {
  class: { nodes: ['class', 'object', 'package'], edges: relationKinds, direction: 'down' },
  object: {
    nodes: ['object', 'package'], edges: ['link', 'association', 'directed-association', 'dependency', 'realization'], direction: 'right',
  },
  package: { nodes: ['package', 'class'], edges: ['dependency', 'realization'], direction: 'right' },
};

export function defaultRelation(type: GraphType): RelationKind {
  if (type === 'object') return 'link';
  return type === 'package' ? 'dependency' : 'association';
}
