import type { DiagramNode, GraphDiagram, StyleSelector } from './model.js';

/** PlantUML Modern Activity, “Grouping or partition” and “Swimlanes”.
 * A local boundary and an arranged lane can share a node kind. Only
 * the lane inventory establishes the latter's presentation role.
 * UML 2.5.1 §§15.6.3.1 and 15.6.4.1 retain ActivityPartition ownership.
 * https://plantuml.com/activity-diagram-beta
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function workflowBoundaryScope(diagram: Pick<GraphDiagram, 'type' | 'swimlanes'>,
  node: Pick<DiagramNode, 'id' | 'kind'>): StyleSelector['workflowScope'] {
  if (diagram.type !== 'activity' && diagram.type !== 'flowchart' && diagram.type !== 'interaction-overview') return;
  if (diagram.swimlanes?.includes(node.id)) return 'lane';
  if (node.kind === 'swimlane' || node.kind === 'group') return 'partition';
}

export function externalWorkflowNote(diagram: Pick<GraphDiagram, 'swimlanes'>, node: DiagramNode): boolean {
  return Boolean(diagram.swimlanes && node.kind === 'note' && node.parent === undefined && node.attachment);
}

/** UML 2.5.1 §§15.6.3.1 and 15.6.4.1 allow nested ActivityPartitions.
 * A lane ranks its top-level cells. Their children retain their
 * authored containment and still own incoming and outgoing flows.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function workflowLaneCells(nodes: readonly DiagramNode[], lanes: ReadonlySet<string>): ReadonlyMap<string, string> {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const cells = new Map<string, string>();
  for (const node of nodes) {
    if (lanes.has(node.id) || cells.has(node.id)) continue;
    const trail = new Set<string>();
    for (let current: DiagramNode | undefined = node; current?.parent && !trail.has(current.id); current = byId.get(current.parent)) {
      trail.add(current.id);
      const cell = lanes.has(current.parent) ? current.id : cells.get(current.id);
      if (!cell) continue;
      for (const id of trail) cells.set(id, cell);
      break;
    }
  }
  return cells;
}


/** A Comment has no token flow (UML 2.5.1 §7.2.3.2). Give a
 * standalone note the receiver's measured rank in its own lane.
 * Attachment chains may lead through other notes. Explicit leaders
 * can cycle, so only a chain ending at an independent cell shares rank.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function shareWorkflowNoteRanks(rankIds: Map<string, string>, cells: ReadonlyMap<string, string>,
  receivers: ReadonlyMap<string, string> | undefined): void {
  if (!receivers?.size) return;
  const aliases = new Map<string, string>();
  for (const [note, receiver] of receivers) {
    const target = cells.get(receiver);
    if (cells.get(note) === note && target && note !== target) aliases.set(note, target);
  }
  for (const note of aliases.keys()) {
    const visited = new Set([note]);
    let receiver = aliases.get(note)!;
    while (aliases.has(receiver) && !visited.has(receiver)) {
      visited.add(receiver);
      receiver = aliases.get(receiver)!;
    }
    if (!visited.has(receiver)) rankIds.set(note, rankIds.get(receiver)!);
  }
}
