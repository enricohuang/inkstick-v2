import type { DiagramEdge } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge } from './graph.js';
import type { PlacedQualifier } from './qualifiers.js';
import { escapeXml } from './text.js';

// UML 2.5.1 §11.5.4 renders the dot where the Association meets the
// Classifier typed by the end. Its radius fits inside the line's other marks.
export const ownershipDotDiameter = 6;
export interface PlacedOwnershipDot {
  readonly edgeIndex: number;
  readonly end: 'source' | 'target';
  readonly owner: string;
  readonly anchor: Point;
  readonly center: Point;
  readonly diameter: number;
  readonly qualified: boolean;
  readonly routeInset: number;
}
const hasQualifier = (edge: DiagramEdge, end: 'source' | 'target') =>
  !!edge[`${end}Qualifiers`]?.length || edge[`${end}QualifierLabel`] !== undefined;
const requested = (edge: DiagramEdge, end: 'source' | 'target') =>
  edge.endAdornments?.[end].ownershipDot === true;
function trim(points: readonly Point[], distance: number): Point[] {
  const result = points.map((p) => ({ ...p }));
  while (result.length > 1 && distance > 0) {
    const a = result[0]!,
      b = result[1]!,
      length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length <= distance) {
      distance -= length;
      result.shift();
    } else {
      result[0] = {
        x: a.x + ((b.x - a.x) * distance) / length,
        y: a.y + ((b.y - a.y) * distance) / length,
      };
      distance = 0;
    }
  }
  if (result.length < 2) throw new Error('A dot terminal needs enough reserved route space.');
  return result;
}
/** A plain terminal receives the other marks outside its dot. Qualifier marks remain at its outer face. */
export function ownershipDotRoute(edge: DiagramEdge, points: Point[]): Point[] {
  let route = points;
  if (requested(edge, 'source') && !hasQualifier(edge, 'source'))
    route = trim(route, ownershipDotDiameter);
  if (requested(edge, 'target') && !hasQualifier(edge, 'target'))
    route = trim([...route].reverse(), ownershipDotDiameter).reverse();
  return route;
}
export function placeOwnershipDots(edges: readonly PlacedEdge[], qualifiers: readonly PlacedQualifier[]): PlacedOwnershipDot[] {
  const dots: PlacedOwnershipDot[] = [];
  for (const [edgeIndex, placed] of edges.entries())
    for (const end of ['source', 'target'] as const) {
      if (!requested(placed.edge, end)) continue;
      const field = end === 'source' ? 'from' : 'to';
      const qualifier = qualifiers.find((q) => q.edgeIndex === edgeIndex && q.end === field);
      let anchor: Point, away: Point;
      if (qualifier) {
        const q = qualifier;
        // This is the box's inner face,where it touches the classifier border.
        anchor = {
          x: q.side === 'east' ? q.x : q.side === 'west' ? q.x + q.width : q.x + q.width / 2,
          y: q.side === 'south' ? q.y : q.side === 'north' ? q.y + q.height : q.y + q.height / 2,
        };
        away = {
          x: q.side === 'east' ? 1 : q.side === 'west' ? -1 : 0,
          y: q.side === 'south' ? 1 : q.side === 'north' ? -1 : 0,
        };
      } else {
        const route = end === 'source' ? placed.points : [...placed.points].reverse();
        anchor = { ...route[0]! };
        const next = route.find((p) => Math.hypot(p.x - anchor.x, p.y - anchor.y) > 1e-8);
        if (!next) throw new Error('An ownership dot needs a finite nonzero route segment.');
        const length = Math.hypot(next.x - anchor.x, next.y - anchor.y);
        away = { x: (next.x - anchor.x) / length, y: (next.y - anchor.y) / length };
      }
      dots.push({
        edgeIndex,
        end,
        owner: placed.edge[field].split('.')[0]!,
        anchor,
        center: {
          x: anchor.x + (away.x * ownershipDotDiameter) / 2,
          y: anchor.y + (away.y * ownershipDotDiameter) / 2,
        },
        diameter: ownershipDotDiameter,
        qualified: !!qualifier,
        routeInset: qualifier ? 0 : ownershipDotDiameter,
      });
    }
  return dots;
}
/** Draw after classifier/qualifier surfaces so their fills cannot erase the accessory. */
export function drawOwnershipDot(canvas: DrawingSurface, dot: PlacedOwnershipDot, edge: DiagramEdge): void {
  const id = edge.id ?? String(dot.edgeIndex);
  canvas.group(
    `data-ownership-dot="${dot.end}" data-dot-edge="${escapeXml(id)}" data-dot-owner="${escapeXml(dot.owner)}" ` +
    `data-dot-x="${dot.center.x}" data-dot-y="${dot.center.y}" data-dot-diameter="${dot.diameter}" data-dot-qualified="${dot.qualified}"`,
    () => canvas.ellipse(dot.center, dot.diameter, dot.diameter, `ownership-${id}-${dot.end}`, true),
  );
}
