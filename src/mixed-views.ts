import type { GraphType, NodeKind } from './model.js';
import { notation, type Notation } from './registry.js';

/** PlantUML Deployment, “Declaring element”, shows structural
 * silhouettes from several UML views. In a mixed Class/Object view,
 * a State symbol is a visual vertex. A StateMachine owns its own
 * executable transitions and regions under UML 2.5.1 §14.2.
 * https://plantuml.com/deployment-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export const mixedStateKinds: readonly NodeKind[] = notation.state.nodes.filter(kind => kind !== 'region' && kind !== 'group');
export const mixedClassifierKinds: ReadonlySet<NodeKind> = new Set([
  'class', 'association-class', 'interface', 'enumeration', 'datatype',
  'component', 'artifact', 'device', 'execution-environment', 'actor', 'usecase',
]);

const structuralFamilies = ['class', 'object', 'component', 'deployment', 'use-case'] satisfies GraphType[];
export const mixedViewNotation: Notation = {
  direction: 'down',
  nodes: [...new Set([...structuralFamilies.flatMap(family => notation[family].nodes), ...mixedStateKinds])],
  edges: [...new Set(structuralFamilies.flatMap(family => notation[family].edges))],
};
