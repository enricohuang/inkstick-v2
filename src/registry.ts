import type { DiagramNode, GraphType, NodeKind, RelationKind } from './model.js';

export interface Notation {
  nodes: readonly NodeKind[];
  edges: readonly RelationKind[];
  direction: 'right' | 'down';
}

const structural = ['association', 'directed-association', 'aggregation', 'composition', 'generalization', 'realization', 'dependency', 'view-connection'] as const;
const activityNodes = ['action', 'object-node', 'decision', 'merge', 'initial', 'final', 'flow-final', 'fork', 'join', 'synchronization', 'split', 'split-merge', 'flow-connector', 'object', 'swimlane'] as const;
const activityFlows = ['control-flow', 'object-flow'] as const;
export function isWorkflowFlow(kind: RelationKind): kind is typeof activityFlows[number] {
  return kind === 'control-flow' || kind === 'object-flow';
}
export const containerKinds = new Set<NodeKind>(['swimlane', 'group', 'region', 'package', 'component', 'class', 'part', 'artifact', 'device', 'execution-environment', 'database', 'system', 'state']);
export const umlPortOwners = new Set<NodeKind>(['class', 'component', 'part', 'device', 'execution-environment']);
export const boundaryPortOwnerShapes = Object.freeze([
  'package', 'rectangle', 'cloud', 'folder', 'card', 'database', 'artifact', 'frame',
  'file', 'queue', 'storage', 'stack', 'hexagon', 'action', 'process',
] as const satisfies readonly NonNullable<DiagramNode['descriptionShape']>[]);
const boundaryPortShapes: ReadonlySet<NonNullable<DiagramNode['descriptionShape']>> = new Set(boundaryPortOwnerShapes);

/** PlantUML Deployment, “Port [port, portin, portout]”. The named
 * attachment points extend to visual stencils. Shape registration
 * determines which owners have a presentation boundary.
 * https://plantuml.com/deployment-diagram#76402ab93d6541bf */
export function isBoundaryPortOwner({ kind, descriptionShape }: Pick<DiagramNode, 'kind' | 'descriptionShape'>): boolean {
  return kind === 'package' || kind === 'artifact' || descriptionShape !== undefined && boundaryPortShapes.has(descriptionShape);
}

export const boxedClassifierKinds = [
  'class', 'association-class', 'interface', 'enumeration', 'datatype', 'stereotype', 'metaclass', 'object',
] as const satisfies readonly NodeKind[];

export const notation: Record<GraphType, Notation> = {
  class: {
    nodes: ['class', 'object', 'package', 'interface', 'enumeration', 'datatype', 'association', 'association-class'],
    edges: [...structural, 'link', 'association-class-binding'],
    direction: 'down',
  },
  object: {
    nodes: ['object', 'association', 'package'], edges: ['link', 'association', 'directed-association', 'dependency', 'realization', 'view-connection'], direction: 'right',
  },
  component: { nodes: ['component', 'interface', 'provided-interface', 'required-interface', 'package', 'artifact'], edges: [...structural, 'assembly', 'connector', 'delegation'], direction: 'right' },
  'composite-structure': {
    nodes: ['class', 'component', 'part', 'interface', 'provided-interface', 'required-interface'],
    edges: ['connector', 'assembly', 'delegation', 'dependency', 'realization', 'view-connection'], direction: 'right',
  },
  package: { nodes: ['package', 'class', 'interface', 'enumeration', 'datatype', 'component'], edges: ['dependency', 'realization', 'import', 'merge', 'view-connection'], direction: 'right' },
  deployment: {
    nodes: ['device', 'execution-environment', 'artifact', 'component', 'database', 'package', 'provided-interface', 'actor', 'usecase'],
    edges: ['association', 'dependency', 'realization', 'link', 'view-connection'], direction: 'right',
  },
  'use-case': {
    nodes: ['actor', 'usecase', 'system', 'package'],
    edges: ['association', 'directed-association', 'generalization', 'include', 'extend', 'dependency', 'realization', 'view-connection'],
    direction: 'right',
  },
  profile: { nodes: ['stereotype', 'metaclass', 'package', 'enumeration'], edges: ['extension', 'generalization', 'dependency', 'realization', 'association', 'import', 'view-connection'], direction: 'down' },
  communication: { nodes: ['object', 'actor', 'component'], edges: ['link', 'message', 'view-connection'], direction: 'right' },
  flowchart: { nodes: ['process', 'terminator', 'decision', 'input-output', 'database', 'document', 'fork', 'join', 'synchronization', 'split', 'split-merge', 'flow-connector', 'swimlane'], edges: ['control-flow'], direction: 'down' },
  activity: { nodes: activityNodes, edges: activityFlows, direction: 'down' },
  'interaction-overview': { nodes: [...activityNodes, 'interaction'], edges: activityFlows, direction: 'down' },
  state: {
    nodes: ['state', 'initial', 'final', 'fork', 'join', 'choice', 'junction', 'history', 'deep-history', 'entry-point', 'exit-point', 'terminate', 'group', 'region'], edges: ['transition', 'view-connection'], direction: 'right',
  },
};

export function defaultRelation(type: GraphType): RelationKind {
  if (type === 'flowchart' || type === 'activity' || type === 'interaction-overview') return 'control-flow';
  if (type === 'state') return 'transition';
  if (type === 'object' || type === 'communication') return 'link';
  if (type === 'composite-structure') return 'connector';
  return type === 'package' ? 'dependency' : 'association';
}

/** Group frames carry comments instead of State containment identities. */
export function isStateFrame(node: Pick<DiagramNode, 'kind' | 'descriptionShape'>): boolean {
  return node.kind === 'group' && node.descriptionShape === 'frame';
}
