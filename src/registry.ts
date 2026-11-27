import { relationKinds, type GraphType, type NodeKind, type RelationKind } from './model.js';

export interface Notation {
  nodes: readonly NodeKind[];
  edges: readonly RelationKind[];
  direction: 'right' | 'down';
}

export const notation: Record<GraphType, Notation> = {
  class: { nodes: ['class', 'object'], edges: relationKinds, direction: 'down' },
  object: {
    nodes: ['object'], edges: ['link', 'association', 'directed-association', 'dependency', 'realization'], direction: 'right',
  },
};

export function defaultRelation(type: GraphType): RelationKind {
  return type === 'object' ? 'link' : 'association';
}
