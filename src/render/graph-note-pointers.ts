import { activityViewShape } from '../activity-shapes.js';
import { activityGlyphBody, activityGlyphContact } from './activity-glyphs.js';
import type { Point } from './canvas.js';
import type { GraphLayout, PlacedNode } from './graph.js';
import type { GraphView } from '../graph-view.js';
import { graphViewEdgeHidden } from '../graph-view.js';
import { graphEdgeVisible } from './parallel-arrows.js';

export type NoteSide = 'left' | 'right' | 'top' | 'bottom';
export interface NotePointer {
  of: string;
  side: NoteSide;
  routed?: true;
  tip: Point;
  base: [Point, Point];
}

export const graphNoteFold = 18;

/** PlantUML Class, “Notes and stereotypes” and “More on notes”, puts the
 * display pointer on the note. Keep its base away from the folded corner
 * and put the tip on the already routed first leg. The remaining tether
 * starts there, preserving the route's semantic endpoints and obstacle gaps.
 * https://plantuml.com/class-diagram */
function notePointer(note: PlacedNode, owner: string, start: Point, next: Point, routed = true): NotePointer | undefined {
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
    of: owner, side, ...(routed && { routed: true as const }),
    tip: routed ? { x: start.x + dx * extent, y: start.y + dy * extent } : next,
    base: [basePoint(center - halfWidth), basePoint(center + halfWidth)],
  };
}

export function placeGraphNotePointers(layout: GraphLayout, view: GraphView): void {
  const callouts = new Map(layout.nodes.filter(node => node.node.noteShape === 'callout').map(node => [node.node.id, node]));
  if (!callouts.size) return;
  for (const { edge, points } of layout.edges) {
    if (edge.kind !== 'annotation' || points.length < 2 || graphViewEdgeHidden(edge, view) || !graphEdgeVisible(edge)) continue;
    const from = callouts.get(edge.from), note = from ?? callouts.get(edge.to);
    if (!note || note.notePointer || view.localNoteCallouts?.has(note.node.id)) continue;
    const owner = from ? edge.to : edge.from;
    const attachment = note.node.attachment;
    if (attachment && (!('of' in attachment) || attachment.of !== owner)) continue;
    const outer = from ? 0 : points.length - 1;
    const step = from ? 1 : -1;
    let inner = outer + step;
    const start = points[outer]!;
    while (points[inner]?.x === start.x && points[inner]?.y === start.y) inner += step;
    const next = points[inner];
    const pointer = next && notePointer(note, owner, start, next);
    if (!pointer) continue;
    note.notePointer = pointer;
    points[outer] = pointer.tip;
    if (Math.abs(outer - inner) > 1) points.splice(from ? 1 : inner + 1, Math.abs(outer - inner) - 1);
  }

  for (const link of layout.noteLinks ?? []) {
    const note = callouts.get(link.note), edge = layout.edges[link.edgeIndex]?.edge;
    if (!note || !edge?.id || view.hidden.has(link.note) || graphViewEdgeHidden(edge, view) || !graphEdgeVisible(edge)) continue;
    const start = link.points.at(-1);
    const next = start && link.points.slice(0, -1).reverse().find(point => point.x !== start.x || point.y !== start.y);
    const pointer = start && next && notePointer(note, edge.id, start, next);
    if (!pointer) continue;
    note.notePointer = pointer;
    link.points[link.points.length - 1] = pointer.tip;
  }
  if (!view.localNoteCallouts?.size) return;
  const byId = new Map(layout.nodes.map(node => [node.node.id, node]));
  for (const [noteId, ownerId] of view.localNoteCallouts) {
    const note = byId.get(noteId), owner = byId.get(ownerId);
    if (!note || !owner) continue;
    note.notePointer = directNotePointer(note, owner);
  }
}

/** The direct wedge stops short of the target stroke. It occupies a
 * measured side gap and therefore reserves no second annotation edge.
 * PlantUML Class, “More on notes.” https://plantuml.com/class-diagram */
function directNotePointer(note: PlacedNode, owner: PlacedNode): NotePointer | undefined {
  const position = note.node.attachment!.position;
  const cx = note.x + note.width / 2, cy = note.y + note.height / 2;
  const clamp = (value: number, start: number, size: number) =>
    Math.max(start + size / 4, Math.min(start + size * 3 / 4, value));
  const anchor = {
    left: { x: note.x + note.width, y: cy },
    right: { x: note.x, y: cy },
    top: { x: cx, y: note.y + note.height },
    bottom: { x: cx, y: note.y },
  }[position];
  const clearance = 6;
  const shape = activityViewShape(owner.node);
  const body = shape ? activityGlyphBody(owner) : owner;
  const boundary = {
    left: { x: body.x, y: clamp(cy, body.y, body.height) },
    right: { x: body.x + body.width, y: clamp(cy, body.y, body.height) },
    top: { x: clamp(cx, body.x, body.width), y: body.y },
    bottom: { x: clamp(cx, body.x, body.width), y: body.y + body.height },
  }[position];
  const dx = position === 'left' ? -clearance : position === 'right' ? clearance : 0;
  const dy = position === 'top' ? -clearance : position === 'bottom' ? clearance : 0;
  const contact = shape ? activityGlyphContact(shape, body, boundary, { x: boundary.x + dx, y: boundary.y + dy }, dx !== 0) : boundary;
  const tip = { x: contact.x + dx, y: contact.y + dy };
  return notePointer(note, owner.node.id, anchor, tip, false);
}
