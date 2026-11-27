import type { DiagramEdge, RelationKind } from '../model.js';
import type { Marker } from './canvas.js';

export interface EdgeNotation {
  source: Marker;
  target: Marker;
  dashed: boolean;
}

// UML 2.5.1 §§7.7.4, 9.2.4.2 and 11.5.4. Class model ends
// retain their UML roles regardless of which direction the route is drawn.
const classRelations: Record<RelationKind, EdgeNotation> = {
  link: { source: 'none', target: 'none', dashed: false },
  association: { source: 'none', target: 'none', dashed: false },
  'directed-association': { source: 'none', target: 'open', dashed: false },
  aggregation: { source: 'diamond', target: 'none', dashed: false },
  composition: { source: 'diamond-filled', target: 'none', dashed: false },
  generalization: { source: 'none', target: 'triangle', dashed: false },
  realization: { source: 'none', target: 'triangle', dashed: true },
  dependency: { source: 'none', target: 'open', dashed: true },
};

export function edgeNotation(edge: DiagramEdge): EdgeNotation {
  return { ...classRelations[edge.kind === 'link' ? edge.linkNotation ?? 'link' : edge.kind] };
}
