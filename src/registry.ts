import type { GraphType, NodeKind, RelationKind } from './model.js';

export interface Notation {
  nodes: readonly NodeKind[];
  edges: readonly RelationKind[];
  direction: 'right' | 'down';
}

export const notation: Record<GraphType, Notation> = {
  class: { nodes: ['class'], edges: ['association', 'generalization'], direction: 'down' },
};

export function defaultRelation(_type: GraphType): RelationKind {
  return 'association';
}
