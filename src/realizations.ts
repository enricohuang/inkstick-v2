import type { DiagramNode, NodeKind } from './model.js';

const implementingKinds: ReadonlySet<NodeKind> = new Set([
  'class', 'association-class', 'component', 'device', 'execution-environment', 'actor', 'usecase',
]);

/** UML 2.5.1 §10.5.6.4 gives the implementing BehavioredClassifier and
 * contract Interface as the two semantic roles. */
export function interfaceRealizationClient(node: Pick<DiagramNode, 'kind'>): boolean {
  return implementingKinds.has(node.kind);
}

const namedRealizationKinds: ReadonlySet<NodeKind> = new Set([
  ...implementingKinds, 'association', 'interface', 'provided-interface', 'required-interface',
  'enumeration', 'datatype', 'stereotype', 'metaclass', 'package', 'object', 'part', 'artifact', 'database',
]);

/** UML 2.5.1 §7.7.3.4 gives Realization a specification and an
 * implementation defined by NamedElements. An instance can participate
 * as a named client without becoming a BehavioredClassifier.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function genericRealizationEndpoint(node: Pick<DiagramNode, 'kind'>): boolean {
  return namedRealizationKinds.has(node.kind);
}
