import type { DiagramNode, NodeKind } from './model.js';
import { boxedClassifierKinds } from './registry.js';

/** PlantUML Class “Lollipop interface” and UML 2.5.1 §10.4.4
 * distinguish a compact Interface symbol from its rectangular contract.
 * An association diamond renders the existing association identity.
 * https://plantuml.com/class-diagram#lollipop-interface
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export const classifierSymbols = ['circle', 'diamond'] as const;
export type ClassifierSymbol = typeof classifierSymbols[number];

export const nodeNotations = ['classifier-box', 'interface-circle', 'association-diamond', 'object-map', 'object-json'] as const;
export type NodeNotation = typeof nodeNotations[number];
const boxed: ReadonlySet<NodeKind> = new Set(boxedClassifierKinds);

/** Select by displayed shape after applying the explicit node notation.
 * Record, Entity and Protocol still use classifier boxes. A JSON panel
 * keeps its data notation even though the semantic kind is Object.
 * https://plantuml.com/class-diagram#declarative-element */
export function nodeNotation(node: Pick<DiagramNode, 'kind' | 'interfaceNotation' | 'objectNotation' | 'descriptionShape'>): NodeNotation | undefined {
  if (node.objectNotation === 'map') return 'object-map';
  if (node.objectNotation === 'json') return 'object-json';
  if (node.kind === 'association') return 'association-diamond';
  if (node.interfaceNotation === 'circle' || node.descriptionShape === 'circle' ||
      node.kind === 'provided-interface' || node.kind === 'required-interface') return 'interface-circle';
  if (boxed.has(node.kind)) return 'classifier-box';
}

/** Type-classifier bodies participate in uniform widths; instances and compact glyphs retain independent footprints. */
export function takesUniformWidth(node: DiagramNode): boolean {
  return node.kind !== 'object' && nodeNotation(node) === 'classifier-box';
}
