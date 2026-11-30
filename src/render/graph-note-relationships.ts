import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';
import type { GraphDiagram } from '../model.js';
import type { Point } from './canvas.js';
import type { GraphLayout } from './graph.js';
import { relationshipRouteMiddle } from './measured-edge-routes.js';

interface NoteRoute { note: string; link: string; floating: boolean }
export interface RelationshipWaypoint { junction: string; tail: string; notes: NoteRoute[] }
export interface RelationshipNoteLeader { edgeIndex: number; note: string; points: Point[] }

const ownerId = (endpoint: string) => endpoint.split('.', 1)[0]!;

/** UML 2.5.1 §§7.8.2.5 and 7.8.15 define a Comment's reference
 * to an Element, which may be a Relationship. PlantUML Class,
 * “Note on links”, supplies the display form. Split the provider's
 * request around a measured waypoint, then join both runs to recover
 * one placed relationship with its original ends and stable identity.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/class-diagram */
export function relationshipNoteWaypoints(
  diagram: GraphDiagram, root: ElkNode, graphNodes: readonly ElkNode[],
  existing: ReadonlyMap<number, { junction: string; tail: string }>,
) {
  const waypoints = new Map<number, RelationshipWaypoint>();
  const anchors = new Map<string, string>();
  const notes = diagram.nodes.filter(node => node.attachment && 'edge' in node.attachment);
  if (!notes.length) return { waypoints, anchors };
  const scopes = new Map(diagram.nodes.map((node, index) => [node.id, { node, box: graphNodes[index]! }]));
  const edges = new Map(diagram.edges.flatMap((edge, index) => edge.id !== undefined ? [[edge.id, index] as const] : []));
  const lineage = (id: string) => {
    const owners = new Set<string>();
    for (let parent = scopes.get(ownerId(id))?.node.parent; parent; parent = scopes.get(parent)?.node.parent) owners.add(parent);
    return owners;
  };
  for (const note of notes) {
    const attachment = note.attachment!;
    if (!('edge' in attachment)) continue;
    const index = edges.get(attachment.edge);
    if (index === undefined || diagram.edges[index]!.rankConstraint === false) continue;
    let waypoint = waypoints.get(index);
    if (!waypoint) {
      const edge = diagram.edges[index]!;
      const previous = existing.get(index);
      waypoint = { junction: previous?.junction ?? 'relationship-note-junction-' + index,
        tail: previous?.tail ?? 'relationship-note-next-' + index, notes: [] };
      if (!previous) {
        const source = lineage(edge.from), target = lineage(edge.to);
        const scope = [...source].find(ancestor => target.has(ancestor));
        const box = scope ? scopes.get(scope)!.box : root;
        (box.children ??= []).push({ id: waypoint.junction, width: 0, height: 0 });
      }
      waypoints.set(index, waypoint);
      anchors.set(attachment.edge, waypoint.junction);
    }
    waypoint.notes.push({ note: note.id, link: 'relationship-note:' + note.id, floating: attachment.floating });
  }
  return { waypoints, anchors };
}

export function relationshipNoteRequests(
  waypoint: RelationshipWaypoint | undefined, ids: ReadonlyMap<string, string>,
): ElkExtendedEdge[] {
  return waypoint?.notes.filter(note => !note.floating).map(note => ({
    id: note.link, sources: [waypoint.junction], targets: [ids.get(note.note)!],
  })) ?? [];
}

export function unsplitNoteLeaders(diagram: GraphDiagram, layout: GraphLayout): RelationshipNoteLeader[] {
  const notes = diagram.nodes.filter(node => node.attachment && 'edge' in node.attachment);
  if (!notes.length) return [];
  const edges = new Map(layout.edges.flatMap((edge, index) => edge.edge.id !== undefined ? [[edge.edge.id, { edge, index }] as const] : []));
  const boxes = new Map(layout.nodes.map(node => [node.node.id, node]));
  const routed = new Set(layout.noteLinks?.map(link => link.note));
  const anchors = new Map(layout.noteAnchors?.map(({ edgeIndex, point }) => [edgeIndex, point]));
  return notes.flatMap(node => {
    if (routed.has(node.id)) return [];
    const attachment = node.attachment!;
    if (!('edge' in attachment) || attachment.floating) return [];
    const relation = edges.get(attachment.edge), note = boxes.get(node.id);
    if (!relation || !note || relation.edge.points.length < 2) return [];
    const tip = anchors.get(relation.index) ?? relationshipRouteMiddle(relation.edge.points);
    const center = { x: note.x + note.width / 2, y: note.y + note.height / 2 };
    const dx = tip.x - center.x, dy = tip.y - center.y;
    const unit = Math.max(Math.abs(dx) / (note.width / 2), Math.abs(dy) / (note.height / 2));
    if (!unit) return [];
    const from = { x: center.x + dx / unit, y: center.y + dy / unit };
    const elbow = Math.abs(dx) >= Math.abs(dy) ? { x: tip.x, y: from.y } : { x: from.x, y: tip.y };
    return [{ edgeIndex: relation.index, note: node.id, points: [tip, elbow, from] }];
  });
}
