import type { DiagramEdge } from './model.js';

/** UML 2.5.1 §11.5.4 gives an AssociationClass a box tether. A separate
 * presentation attachment shares that contact geometry and keeps the
 * node's authored kind and the relationship's endpoints.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function associationBox(edge: Pick<DiagramEdge, 'associationClass' | 'associationAttachment'>): string | undefined {
  return edge.associationAttachment?.node ?? edge.associationClass;
}

/** The path contact is the drawing source. The primary relationship
 * supplies identity and scope through its original model entry. */
export function associationTetherView(edge: DiagramEdge): DiagramEdge | undefined {
  const attachment = edge.associationAttachment;
  if (!attachment) return;
  return { from: edge.from, to: attachment.node, kind: 'annotation', label: attachment.label,
    endNotation: attachment.endNotation, navigation: attachment.navigation, interfaces: attachment.interfaces };
}
