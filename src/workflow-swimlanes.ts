import type { DiagramNode, GraphDiagram } from './model.js';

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
