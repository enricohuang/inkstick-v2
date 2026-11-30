import type { Point } from './canvas.js';
import type { GraphLayout, PlacedNode } from './graph.js';
import type { GraphView } from '../graph-view.js';
import { graphViewEdgeHidden } from '../graph-view.js';
import { graphEdgeVisible } from './parallel-arrows.js';

export type NoteSide = 'left' | 'right' | 'top' | 'bottom';
export interface NotePointer {
  of: string;
  side: NoteSide;
  routed: true;
  tip: Point;
  base: [Point, Point];
}

export const graphNoteFold = 18;

/** PlantUML Class, “Notes and stereotypes” and “More on notes”, puts the
 * display pointer on the note. Keep its base away from the folded corner
 * and put the tip on the already routed first leg. The remaining tether
 * starts there, preserving the route's semantic endpoints and obstacle gaps.
 * https://plantuml.com/class-diagram */
function notePointer(note: PlacedNode, owner: string, start: Point, next: Point): NotePointer | undefined {
  const dx = next.x - start.x, dy = next.y - start.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 5) return;
  const { x, y, width, height } = note;
  const faces: [NoteSide, number][] = [
    ['left', Math.abs(start.x - x)], ['right', Math.abs(start.x - x - width)],
    ['top', Math.abs(start.y - y)], ['bottom', Math.abs(start.y - y - height)],
  ];
  const side = faces.reduce((nearest, face) => face[1] < nearest[1] ? face : nearest)[0];
  const vertical = side === 'left' || side === 'right';
  const minimum = (vertical ? y : x) + (side === 'right' ? graphNoteFold : 0) + 2;
  const maximum = (vertical ? y + height : x + width) - (side === 'top' ? graphNoteFold : 0) - 2;
  const axisValue = vertical ? start.y : start.x;
  const center = Math.max(minimum + 2, Math.min(maximum - 2, axisValue));
  const halfWidth = Math.min(7, center - minimum, maximum - center);
  const fixed = side === 'left' ? x : side === 'right' ? x + width : side === 'top' ? y : y + height;
  const basePoint = (value: number) => vertical ? { x: fixed, y: value } : { x: value, y: fixed };
  const extent = Math.min(24, distance * 0.75) / distance;
  return {
    of: owner, side, routed: true,
    tip: { x: start.x + dx * extent, y: start.y + dy * extent },
    base: [basePoint(center - halfWidth), basePoint(center + halfWidth)],
  };
}

export function placeGraphNotePointers(layout: GraphLayout, view: GraphView): void {
  const callouts = new Map(layout.nodes.filter(node => node.node.noteShape === 'callout').map(node => [node.node.id, node]));
  if (!callouts.size) return;
  for (const { edge, points } of layout.edges) {
    if (edge.kind !== 'annotation' || points.length < 2 || graphViewEdgeHidden(edge, view) || !graphEdgeVisible(edge)) continue;
    const from = callouts.get(edge.from), note = from ?? callouts.get(edge.to);
    if (!note) continue;
    const outer = from ? 0 : points.length - 1;
    const step = from ? 1 : -1;
    let inner = outer + step;
    const start = points[outer]!;
    while (points[inner]?.x === start.x && points[inner]?.y === start.y) inner += step;
    const next = points[inner];
    const pointer = next && notePointer(note, from ? edge.to : edge.from, start, next);
    if (!pointer) continue;
    note.notePointer = pointer;
    points[outer] = pointer.tip;
    if (Math.abs(outer - inner) > 1) points.splice(from ? 1 : inner + 1, Math.abs(outer - inner) - 1);
  }
}
