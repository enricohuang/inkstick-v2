import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { GraphDiagram } from '../model.js';
import type { Point } from './canvas.js';
import { groupGraphNoteUnits, packGraphNoteUnit } from './graph-note-units.js';
import type { SwimlaneMeasurement } from './swimlanes.js';

interface CellContent { measurement: SwimlaneMeasurement; offset: Point }

/** UML 2.5.1 §15.6.4.1 and Figure 15.70 describe partition lanes.
 * A Comment has no token flow (§7.2.3.2). Its measured side unit
 * occupies the action's lane and rank, while its body and the action
 * retain distinct positions and ownership.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function measureSwimlaneNoteUnits(diagram: GraphDiagram, measurements: readonly SwimlaneMeasurement[]) {
  const roots = new Map<string, SwimlaneMeasurement>();
  const content = new Map<string, CellContent[]>();
  const owningCell = new Map<string, string>();
  if (!diagram.nodes.some(node => node.attachment)) return { roots, content, owningCell };
  const byLane = new Map<string, ElkNode[]>();
  const byId = new Map(measurements.map(measurement => [measurement.node.id, measurement]));
  for (const { node, width, height } of measurements) {
    if (!node.parent) continue;
    const siblings = byLane.get(node.parent) ?? [];
    siblings.push({ id: node.id, width, height });
    byLane.set(node.parent, siblings);
  }
  for (const [lane, children] of byLane) {
    const root: ElkNode = { id: 'swimlane-note-root:' + lane, children };
    const ids = new Map(children.map(child => [child.id, child.id]));
    const units = groupGraphNoteUnits(root, diagram, ids);
    if (!units.size) continue;
    const pack = (node: ElkNode): ElkNode =>
      node.children ? packGraphNoteUnit({ ...node, children: node.children.map(pack) }, units)! : node;
    const collect = (node: ElkNode, origin: Point): CellContent[] => {
      const offset = { x: origin.x + (node.x ?? 0), y: origin.y + (node.y ?? 0) };
      return node.children ? node.children.flatMap(child => collect(child, offset)) : [{ measurement: byId.get(node.id)!, offset }];
    };
    for (const candidate of root.children ?? []) {
      if (!units.has(candidate.id)) continue;
      const box = pack(candidate);
      const members = collect(box, { x: 0, y: 0 });
      const primary = members[0]!.measurement;
      const key = primary.node.id;
      roots.set(key, { ...primary, width: box.width!, height: box.height! });
      content.set(key, members);
      for (const member of members) owningCell.set(member.measurement.node.id, key);
    }
  }
  return { roots, content, owningCell };
}
