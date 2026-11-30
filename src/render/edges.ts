import { relationshipViewKind, type AssociationEndNotation, type DiagramEdge, type DiagramNode, type RelationKind } from '../model.js';
import type { Marker } from './canvas.js';
import type { RendererName } from './backend.js';

export interface EdgeNotation {
  source: Marker;
  target: Marker;
  dashed: boolean;
  authoredEnds?: boolean;
}

// UML 2.5.1 §§7.7.4, 9.2.4.2 and 11.5.4. Class model ends
// retain their UML roles regardless of which direction the route is drawn.
const classRelations: Record<RelationKind, EdgeNotation> = {
  // A view connection is drawing data. UML 2.5.1 §§7.7.3.1 and
  // 11.5.3 define the separate Dependency and Association semantics.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  'view-connection': { source: 'none', target: 'none', dashed: false },
  connector: { source: 'none', target: 'none', dashed: false },
  assembly: { source: 'none', target: 'none', dashed: false },
  delegation: { source: 'none', target: 'none', dashed: false },
  link: { source: 'none', target: 'none', dashed: false },
  association: { source: 'none', target: 'none', dashed: false },
  'association-class-binding': { source: 'none', target: 'none', dashed: true },
  // UML 2.5.1 §7.2.4 and Figure 7.2 depict an undirected dashed tether.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  annotation: { source: 'none', target: 'none', dashed: true },
  'directed-association': { source: 'none', target: 'open', dashed: false },
  aggregation: { source: 'diamond', target: 'none', dashed: false },
  composition: { source: 'diamond-filled', target: 'none', dashed: false },
  generalization: { source: 'none', target: 'triangle', dashed: false },
  realization: { source: 'none', target: 'triangle', dashed: true },
  dependency: { source: 'none', target: 'open', dashed: true },
  import: { source: 'none', target: 'open', dashed: true },
  merge: { source: 'none', target: 'open', dashed: true },
  include: { source: 'none', target: 'open', dashed: true },
  extend: { source: 'none', target: 'open', dashed: true },
  'control-flow': { source: 'none', target: 'open', dashed: false },
  'object-flow': { source: 'none', target: 'open', dashed: false },
  // UML 2.5.1 §12.3.4 places the solid Extension arrowhead at the extended Class.
  extension: { source: 'none', target: 'triangle-filled', dashed: false },
  message: { source: 'none', target: 'open', dashed: false },
  transition: { source: 'none', target: 'open', dashed: false },
};

const endViewMarkers: Record<NonNullable<AssociationEndNotation['source']>, Marker> = {
  aggregation: 'diamond', composition: 'diamond-filled', generalization: 'triangle',
  'filled-arrow': 'arrow-filled', 'notched-arrow': 'arrow-notched', 'non-navigable': 'non-navigable',
  'dotted-triangle': 'triangle-dots', square: 'square', 'encircled-plus': 'encircled-plus', 'crow-foot': 'crow-foot',
  'filled-circle': 'circle-filled', 'barred-triangle': 'triangle-bar',
  'half-arrow-clockwise': 'half-open-clockwise', 'half-arrow-counterclockwise': 'half-open-counterclockwise',
};

/** A named view selects a glyph at the written end. An explicit glyph
 * has priority on its side. Navigation can still open the other end.
 * PlantUML Deployment, “Appendix: All type of arrow head or '0' arrow”.
 * https://plantuml.com/deployment-diagram */
export function edgeNotation(edge: DiagramEdge): EdgeNotation {
  const notation = classRelations[relationshipViewKind(edge)];
  const dashed = edge.style?.line ? edge.style.line === 'dashed' : notation.dashed;
  const ends = edge.endNotation;
  const ordinaryCrosses = (edge.kind === 'association' || edge.kind === 'view-connection') &&
    ends && Object.values(ends).every(end => end === undefined || end === 'non-navigable');
  const authoredEnds = !ordinaryCrosses && (ends !== undefined ||
    (edge.navigation !== undefined && edge.kind !== 'association' && edge.kind !== 'view-connection'));
  if (!authoredEnds) return { ...notation, dashed };
  const markerAt = (side: 'source' | 'target'): Marker => {
    const named = ends?.[side];
    if (named) return endViewMarkers[named];
    if (edge.navigation === undefined || notation[side].startsWith('diamond')) return notation[side];
    return edge.navigation === side || edge.navigation === 'both' ? 'open' : 'none';
  };
  return { source: markerAt('source'), target: markerAt('target'), dashed, authoredEnds: true };
}

/** Authored width and dash arrays use logical units. Excalidraw's
 * pinned shape-options adapter supplies its own default dashed pen.
 * See the source and license in ./vendor/excalidraw.ts. */
export function edgeShaftPaint(style: DiagramEdge['style'], renderer: RendererName): DiagramEdge['style'] {
  if (!style || style.width !== undefined) return style;
  if (style.line === 'bold') return { ...style, width: 4 };
  if (renderer === 'inkstick' && (style.dash?.some(length => length > 0) || style.line === 'dashed' || style.line === 'dotted'))
    return { ...style, width: 1.8 };
  return style;
}

/** UML 2.5.1 §10.4.4 presents a realization as a stem on a lollipop. */
export function edgeViewNotation(edge: DiagramEdge, target?: DiagramNode): EdgeNotation {
  if (edge.kind === 'realization' && target?.kind === 'interface' && target.interfaceNotation === 'circle' && !target.classifierSymbol) {
    return { source: 'none', target: 'none', dashed: false };
  }
  return edgeNotation(edge);
}

/** UML 2.5.1 §§7.4.4, 12.2.4 and 18.1.4 specify relationship keywords. */
export function edgeLabel(edge: DiagramEdge): string {
  const keyword = edge.showKindLabel !== false && ['import', 'merge', 'include', 'extend'].includes(edge.kind) ? `«${edge.kind}»` : '';
  const label = [keyword, edge.label ?? ''].filter(Boolean).join('\n');
  const guard = edge.guard && edge.guardDisplay !== 'hidden'
    ? edge.guardDisplay === 'plain' ? edge.guard : `[${edge.guard}]`
    : '';
  // UML 2.5.1 §14.2.4.8 places a transition trigger, guard and effect
  // on the same caption, in that order.
  const caption = edge.kind === 'transition'
    ? [edge.trigger, label, guard, edge.effect ? `/ ${edge.effect}` : '']
    : [label, guard];
  const joined = caption.filter(Boolean).join(' ');
  // UML 2.5.1 §17.9.1.3 allows nesting, concurrent terms and recurrence.
  // Keep the authored sequence expression as text, including decimal points.
  return edge.sequence ? `${edge.sequence}: ${joined}` : joined;
}
