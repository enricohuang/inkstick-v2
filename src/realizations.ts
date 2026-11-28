import type { DiagramNode, NodeKind } from './model.js';

const implementingKinds: ReadonlySet<NodeKind> = new Set([
  'class', 'association-class', 'component', 'device', 'execution-environment', 'actor', 'usecase',
]);

/** UML 2.5.1 §10.5.6.4 gives the implementing BehavioredClassifier and
 * contract Interface as the two semantic roles. */
export function interfaceRealizationClient(node: Pick<DiagramNode, 'kind'>): boolean {
  return implementingKinds.has(node.kind);
}
