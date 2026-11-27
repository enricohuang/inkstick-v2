import { relationKinds, type GraphType, type NodeKind, type RelationKind } from './model.js';

export interface Notation {
  nodes: readonly NodeKind[];
  edges: readonly RelationKind[];
  direction: 'right' | 'down';
}

const structural = ['association', 'directed-association', 'aggregation', 'composition', 'generalization', 'realization', 'dependency'] as const;
export const containerKinds = new Set<NodeKind>(['package', 'component']);

export const notation: Record<GraphType, Notation> = {
  class: { nodes: ['class', 'object', 'package', 'interface', 'enumeration', 'datatype'], edges: relationKinds.filter(kind => kind !== 'import' && kind !== 'merge' && kind !== 'connector'), direction: 'down' },
  object: {
    nodes: ['object', 'package'], edges: ['link', 'association', 'directed-association', 'dependency', 'realization'], direction: 'right',
  },
  component: { nodes: ['component', 'interface', 'provided-interface', 'required-interface', 'package', 'artifact'], edges: [...structural, 'connector'], direction: 'right' },
  package: { nodes: ['package', 'class', 'interface', 'enumeration', 'datatype', 'component'], edges: ['dependency', 'realization', 'import', 'merge'], direction: 'right' },
};

export function defaultRelation(type: GraphType): RelationKind {
  if (type === 'object') return 'link';
  return type === 'package' ? 'dependency' : 'association';
}
