import { selectedMember } from '../members.js';
import type { GraphView } from '../graph-view.js';
import { graphViewEdgeHidden } from '../graph-view.js';
import type { GraphLayout, PlacedNode } from './graph.js';
import { memberRowBand } from './members.js';
import { moveOrthogonalEnd } from './orthogonal-ends.js';
import { expanded, routeOrthogonal, simplifyRoute } from './orthogonal-routing.js';
import { classifierBody } from './templates.js';

/** PlantUML Class, “Note on field or method”, places the leader on the
 * selected row. Resolve the painted band after layout and template fitting.
 * The intermediate routing geometry carries no UML Port identity.
 * https://plantuml.com/class-diagram */
export function routeGraphMemberNotes(layout: GraphLayout, view: GraphView): void {
  const notes = layout.nodes.filter(node => {
    const attachment = node.node.attachment;
    return attachment && 'of' in attachment && attachment.member !== undefined && !attachment.floating;
  });
  if (!notes.length) return;
  const byId = new Map(layout.nodes.map(node => [node.node.id, node]));
  const notesById = new Map(notes.map(note => [note.node.id, note]));
  for (const placed of layout.edges) {
    if (placed.derived !== 'note-attachment' || graphViewEdgeHidden(placed.edge, view)) continue;
    const note = notesById.get(placed.edge.from), owner = byId.get(placed.edge.to);
    const ref = note?.node.attachment;
    if (!note || !owner || !ref || !('of' in ref) || ref.member === undefined) continue;
    const entry = selectedMember(owner.node, ref.member);
    const band = entry && memberRowBand(owner, entry.key);
    if (!band) continue;
    const targetSide = ref.position === 'left' ? -1 : 1;
    const tip = {
      x: owner.x + (targetSide > 0 ? classifierBody(owner).width : 0),
      y: owner.y + band.top + band.height / 2,
    };
    const noteSide = tip.x >= note.x + note.width / 2 ? 1 : -1;
    const from = {
      x: note.x + (noteSide > 0 ? note.width : 0),
      y: Math.max(note.y + (noteSide > 0 ? 28 : 9), Math.min(note.y + note.height - 9, tip.y)),
    };
    const depart = { ...from, x: from.x + noteSide * 9 };
    const approach = { ...tip, x: tip.x + targetSide * 9 };
    const ancestors = new Set<string>();
    for (const endpoint of [note, owner]) {
      for (let parent = endpoint.node.parent; parent; parent = byId.get(parent)?.node.parent) ancestors.add(parent);
    }
    const boxes = layout.nodes.filter(node => !ancestors.has(node.node.id)).map(node =>
      expanded(node === owner ? physicalClassifier(node) : node, 4));
    const detail = [
      ...layout.nodes.flatMap(node => node.ports.filter(port => !port.hidden).flatMap(port => [port, ...(port.caption ? [port.caption] : [])])),
      ...(layout.qualifiers ?? []),
    ].map(box => expanded(box, 3));
    const route = routeOrthogonal(depart, approach, [...boxes, ...detail]) ??
      routeOrthogonal(depart, approach, boxes);
    if (route) placed.points = simplifyRoute([from, ...route, tip]);
    else if (placed.points.length > 1) moveOrthogonalEnd(placed.points, 'to', tip);
  }
}

function physicalClassifier(node: PlacedNode) {
  return { ...classifierBody(node), x: node.x };
}
