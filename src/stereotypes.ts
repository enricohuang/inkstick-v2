import type { DiagramNode, NodeStereotype, Stereotype } from './model.js';

/** PlantUML Sequence, “Stereotypes and Spots”. The diagram chooses
 * default delimiters. An explicit display format travels with its tag.
 * Format the caption before measuring it. https://plantuml.com/sequence-diagram */
export function formatStereotypeLabel(value: Stereotype, fallback: 'guillemet' | 'angle' = 'guillemet'): string {
  const label = typeof value === 'string' ? value : value.label ?? value.name;
  const delimiters = (typeof value === 'string' ? undefined : value.delimiters) ?? fallback;
  if (delimiters === 'none') return label;
  return delimiters === 'angle' ? `<<${label}>>` : `«${label}»`;
}

type AuthoredStereotypes = Pick<DiagramNode, 'stereotype' | 'stereotypes'>;

function authoredStereotypes(node: AuthoredStereotypes): readonly NodeStereotype[] {
  return node.stereotypes ?? (node.stereotype ? [node.stereotype] : []);
}

/** Selectors use the authored identities. UML 2.5.1 §12.3.4
 * describes display notation for stereotype names; an Inkstick
 * label can carry its own spelling and delimiters for rendering.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function nodeStereotypes(node: AuthoredStereotypes): string[] {
  return authoredStereotypes(node).map(value => typeof value === 'string' ? value : value.name);
}

export function nodeStereotypeLabels(node: AuthoredStereotypes, fallback: 'guillemet' | 'angle' = 'guillemet'): string[] {
  return authoredStereotypes(node).map(value => formatStereotypeLabel(value, fallback));
}
