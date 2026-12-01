import type { DiagramEdge } from './model.js';

/** UML 2.5.1 §11.5.4 gives an AssociationClass a box tether. A separate
 * presentation attachment shares that contact geometry and keeps the
 * node's authored kind and the relationship's endpoints.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function associationBox(edge: Pick<DiagramEdge, 'associationClass' | 'associationAttachment'>): string | undefined {
  return edge.associationAttachment?.node ?? edge.associationClass;
}
