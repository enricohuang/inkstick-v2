import type { DiagramNode, NodeKind, Spot } from './model.js';

export const classifierNotations = [
  'annotation', 'entity', 'exception', 'protocol', 'record', 'dataclass', 'struct', 'metaclass', 'stereotype',
] as const;
export type ClassifierNotation = typeof classifierNotations[number];

/** PlantUML Class “Declarative element” shows the box and spot for each
 * notation. UML 2.5.1 §§9.2 and 10.4 give the Classifier and Interface
 * their separate semantic roles. The notation field affects the view.
 * https://plantuml.com/class-diagram#declarative-element
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export const classifierNotationDefinitions = {
  annotation: { kind: 'interface', spot: { label: '@', color: '#E3664A' } },
  entity: { kind: 'class', spot: { label: 'E', color: '#ADD1B2' } },
  exception: { kind: 'class', spot: { label: 'X', color: '#E3664A' } },
  protocol: { kind: 'interface', spot: { label: 'P', color: '#F1F1F1' } },
  record: { kind: 'class', spot: { label: 'R', color: '#FFA500' } },
  dataclass: { kind: 'class', spot: { label: 'D', color: '#A9A0DA' } },
  struct: { kind: 'class', spot: { label: 'S', color: '#F1F1F1' } },
  metaclass: { kind: 'class', spot: { label: 'M', color: '#D1D1D1' } },
  stereotype: { kind: 'class', spot: { label: 'S', color: '#FF77FF' } },
} as const satisfies Record<ClassifierNotation, { kind: 'class' | 'interface'; spot: Spot }>;

const normalNotations: Partial<Record<NodeKind, string>> = {
  class: 'class', 'association-class': 'class', association: 'diamond',
  interface: 'interface', enumeration: 'enum', datatype: 'datatype',
  metaclass: 'metaclass', stereotype: 'stereotype',
};

export function classifierViewNotation(node: Pick<DiagramNode, 'kind' | 'classifierNotation' | 'classifierSymbol'>): string | undefined {
  return node.classifierSymbol ?? node.classifierNotation ?? normalNotations[node.kind];
}

/** PlantUML Class “Specific Spot” lets an authored mark replace the
 * derived mark. The displayed character carries no UML identity.
 * https://plantuml.com/class-diagram#specific-spot */
export function classifierSpot(node: Pick<DiagramNode, 'classifierNotation' | 'spot'>): Spot | undefined {
  return node.spot ?? (node.classifierNotation ? classifierNotationDefinitions[node.classifierNotation].spot : undefined);
}
