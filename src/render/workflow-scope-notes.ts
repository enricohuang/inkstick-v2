import type { DiagramEdge, DiagramNode, GraphDiagram } from '../model.js';
import { externalWorkflowNote } from '../workflow-swimlanes.js';
import type { Point } from './canvas.js';
import { shiftGraphOrigin } from './graph-aspect.js';
import { measureGraphNote } from './graph-note-body.js';
import type { NoteSide } from './graph-note-pointers.js';
import type { GraphLayout, PlacedEdge, PlacedNode } from './graph.js';
import { relationshipRouteMiddle, routeIndependentEdge, routeIndependentLabel } from './measured-edge-routes.js';
import { expanded, overlaps, routeOrthogonal, simplifyRoute, type Rectangle } from './orthogonal-routing.js';
import { styleRelationship } from './graph-text-rules.js';
import { orderedDiagramRules } from './page-style.js';
import { measureRelationshipName } from './relationship-labels.js';
import type { TextMetrics } from './text.js';
import { fitWorkflowEnds } from './workflow.js';

const ownerId = (endpoint: string) => endpoint.split('.', 1)[0]!;
const opposite: Record<NoteSide, NoteSide> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };
const horizontal = (side: NoteSide) => side === 'left' || side === 'right';
const before = (side: NoteSide) => side === 'left' || side === 'top';
const margin = 72;
interface ScopeAnnotation { edge: DiagramEdge; index: number }

/** UML 2.5.1 §§7.2.3.2, 7.8.2.5 and 15.6.4.1 distinguish a Comment
 * reference from containment and the flow in an ActivityPartition. Measure
 * and rank the complete workflow before placing comments around its frame.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function workflowBody(diagram: GraphDiagram) {
  const notes = diagram.nodes.filter(node => externalWorkflowNote(diagram, node));
  const annotations: ScopeAnnotation[] = [];
  if (!diagram.swimlanes) return { diagram, notes, annotations };
  const noteIds = new Set(notes.map(note => note.id));
  const lanes = new Set(diagram.swimlanes);
  const edges = diagram.edges.filter((edge, index) => {
    const from = ownerId(edge.from), to = ownerId(edge.to);
    if (edge.kind !== 'annotation' || (!noteIds.has(from) && !noteIds.has(to) && !lanes.has(from) && !lanes.has(to))) return true;
    annotations.push({ edge, index });
    return false;
  });
  return notes.length || annotations.length
    ? { diagram: { ...diagram, nodes: diagram.nodes.filter(node => !noteIds.has(node.id)), edges }, notes, annotations }
    : { diagram, notes, annotations };
}

function bounds(boxes: readonly Rectangle[]): Rectangle {
  const x = Math.min(...boxes.map(box => box.x)), y = Math.min(...boxes.map(box => box.y));
  return {
    x, y, width: Math.max(...boxes.map(box => box.x + box.width)) - x,
    height: Math.max(...boxes.map(box => box.y + box.height)) - y,
  };
}

function faceCoordinate(box: Rectangle, side: NoteSide): number {
  return horizontal(side) ? box.x + (before(side) ? 0 : box.width) : box.y + (before(side) ? 0 : box.height);
}

function sidePlacement(size: Rectangle, target: Rectangle, body: Rectangle, side: NoteSide, occupied: readonly Rectangle[]): Rectangle {
  const along = horizontal(side) ? 'y' : 'x', extent = horizontal(side) ? 'height' : 'width';
  const preferred = target[along] + (target[extent] - size[extent]) / 2;
  const bodySide = faceCoordinate(body, side), targetSide = faceCoordinate(target, side);
  const cross = before(side)
    ? Math.min(bodySide, targetSide) - margin - (horizontal(side) ? size.width : size.height)
    : Math.max(bodySide, targetSide) + margin;
  const rectangle = (value: number) => ({ ...size, x: horizontal(side) ? cross : value, y: horizontal(side) ? value : cross });
  const candidates = [preferred, ...occupied.flatMap(box => [box[along] - size[extent] - 24, box[along] + box[extent] + 24])];
  candidates.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
  return rectangle(candidates.find(value => !occupied.some(box => overlaps(rectangle(value), box)))!);
}

function sideContact(box: Rectangle, side: NoteSide, offset = 0): Point {
  const coordinate = faceCoordinate(box, side) + (before(side) ? -offset : offset);
  return horizontal(side) ? { x: coordinate, y: box.y + box.height / 2 } : { x: box.x + box.width / 2, y: coordinate };
}

function scopeLeader(note: Rectangle, receiver: Rectangle, side: NoteSide, obstacles: readonly Rectangle[]): Point[] {
  const from = sideContact(note, opposite[side]), to = sideContact(receiver, side);
  const path = routeOrthogonal(sideContact(note, opposite[side], 7), sideContact(receiver, side, 7),
    obstacles.map(box => expanded(box, 4)));
  const bend = horizontal(side) ? { x: from.x, y: to.y } : { x: to.x, y: from.y };
  return simplifyRoute([from, ...(path ?? [bend]), to]);
}

export function arrangeWorkflowNotes(
  diagram: GraphDiagram, layout: GraphLayout, notes: readonly DiagramNode[], annotations: readonly ScopeAnnotation[], text: TextMetrics,
): void {
  if ((!notes.length && !annotations.length) || !layout.nodes.length) return;
  const nodes = new Map(layout.nodes.map(node => [node.node.id, node]));
  const edges = new Map(layout.edges.flatMap(edge => edge.edge.id ? [[edge.edge.id, edge] as const] : []));
  const groups = new Map<string, PlacedNode[]>();
  for (const placed of layout.nodes) if (placed.node.partitionGroup) {
    const group = placed.node.partitionGroup;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(placed);
  }
  const scope = (node: PlacedNode) => node.node.partitionGroup ? groups.get(node.node.partitionGroup)! : [node];
  const body = bounds(layout.nodes);
  const occupied: Rectangle[] = [];
  const pending = new Map(notes.map(note => [note.id, note]));
  function placeNote(note: DiagramNode): void {
    if (!pending.delete(note.id)) return;
    const attachment = note.attachment!;
    let target: Rectangle;
    if ('of' in attachment) {
      const owner = ownerId(attachment.of), dependency = pending.get(owner);
      if (dependency) placeNote(dependency);
      const placed = nodes.get(owner);
      if (!placed) return;
      target = bounds(scope(placed));
    } else {
      const points = edges.get(attachment.edge)?.points;
      if (!points || points.length < 2) return;
      target = { ...relationshipRouteMiddle(points), width: 0, height: 0 };
    }
    const measured = measureGraphNote(note, text, diagram.stereotypeDelimiters);
    const box = sidePlacement({ x: 0, y: 0, width: measured.width, height: measured.height }, target, body, attachment.position, occupied);
    const placed = { ...measured, ...box, depth: 0, hasChildren: false, ports: [] };
    occupied.push(placed);
    nodes.set(note.id, placed);
    layout.nodes.push(placed);
  }
  notes.forEach(placeNote);

  const bodyRoutes = [...layout.edges];
  const placedAnnotations: PlacedEdge[] = [];
  const edgeRules = orderedDiagramRules(diagram).filter(({ selector }) => selector.target === 'element' || selector.target === 'edge');
  const clearInk = [
    ...(layout.annotations ?? []), ...layout.edges.flatMap(edge => edge.labels),
    ...layout.nodes.flatMap(node => node.ports.flatMap(port => port.caption ? [port.caption] : [])),
  ];
  function obstaclesFor(source: PlacedNode, target?: PlacedNode): Rectangle[] {
    return [...clearInk, ...layout.nodes.flatMap(node => {
      if (node === source || node === target) return [];
      if (node.lane) {
        if (node.laneFrame === false) return [];
        return [node.lane.columns ? { ...node, height: node.lane.headerSize } : { ...node, width: node.lane.headerSize }];
      }
      if (node.hasChildren) return node.headerHeight ? [{ ...node, height: node.headerHeight }] : [];
      return [node];
    })];
  }

  for (const { edge: authored, index } of annotations) {
    const edge = edgeRules.length ? styleRelationship(authored, edgeRules) : authored;
    const source = nodes.get(ownerId(edge.from)), target = nodes.get(ownerId(edge.to));
    if (!source || !target) continue;
    const sourceNote = source.node.attachment, targetNote = target.node.attachment;
    const sourceOwns = sourceNote && 'of' in sourceNote && sourceNote.of === edge.to;
    const targetOwns = targetNote && 'of' in targetNote && targetNote.of === edge.from;
    const note = sourceOwns ? source : targetOwns ? target : undefined;
    const receiver = sourceOwns ? target : source;
    const side = note?.node.attachment?.position;
    let obstacles = obstaclesFor(source, target);
    let points: Point[];
    if (note && side && (receiver.lane || receiver.node.partitionGroup)) {
      // All slices depict one partition. Reach the exposed face in the
      // requested direction while retaining the authored endpoint ID.
      const sign = before(side) ? 1 : -1;
      const outer = scope(receiver).reduce((best, next) => sign * (faceCoordinate(next, side) - faceCoordinate(best, side)) < 0 ? next : best);
      obstacles = obstaclesFor(note, outer);
      points = scopeLeader(note, outer, side, obstacles);
      if (targetOwns) points.reverse();
    } else {
      const reception = (placed: PlacedNode, endpoint: string) => placed.ports.find(port => placed.node.id + '.' + port.id === endpoint) ?? placed;
      points = routeIndependentEdge(reception(source, edge.from), reception(target, edge.to), obstacles);
    }
    const label = measureRelationshipName(edge, text, text.terminal ? undefined : edge.style?.text,
      { wrapWidth: 220, padding: 8, omitEmptyRows: true });
    const placed = { edge, points, labels: routeIndependentLabel(points, label, obstacles) };
    placedAnnotations.push(placed);
    layout.edges.splice(index, 0, placed);
  }
  fitWorkflowEnds(layout.nodes, placedAnnotations);
  const routeIndexes = new Map(layout.edges.map((edge, index) => [edge, index]));
  for (const row of [...layout.noteAnchors ?? [], ...layout.noteLinks ?? []]) row.edgeIndex = routeIndexes.get(bodyRoutes[row.edgeIndex]!)!;

  // Preserve the relationship's real waypoint. In a lane arrangement its
  // annotation can use the same obstacle grid as a node leader.
  const relationshipWaypoints = new Map(layout.noteAnchors?.map(row => [row.edgeIndex, row.point]));
  for (const note of notes) {
    const attachment = note.attachment!, placed = nodes.get(note.id);
    if (!placed || 'of' in attachment || attachment.floating) continue;
    const relationship = edges.get(attachment.edge);
    if (!relationship || relationship.points.length < 2) continue;
    const edgeIndex = routeIndexes.get(relationship)!;
    const tip = relationshipWaypoints.get(edgeIndex) ?? relationshipRouteMiddle(relationship.points);
    const points = routeIndependentEdge({ ...tip, width: 0, height: 0 }, placed, obstaclesFor(placed));
    (layout.noteLinks ??= []).push({ edgeIndex, note: note.id, points });
  }
  const ink = bounds([
    ...layout.nodes, ...placedAnnotations.flatMap(edge => edge.labels),
    ...[...placedAnnotations, ...(layout.noteLinks ?? [])].flatMap(edge =>
      edge.points.map(point => ({ ...point, width: 0, height: 0 }))),
  ]);
  const dx = Math.max(0, 32 - ink.x), dy = Math.max(0, 32 - ink.y);
  shiftGraphOrigin(layout, dx, dy);
  layout.width = Math.max(layout.width, ink.x + ink.width + dx + 40);
  layout.height = Math.max(layout.height, ink.y + ink.height + dy + 40);
}
