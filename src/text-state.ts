import type { DiagramEdge, DiagramNode } from './model.js';
import { reorderIndexedLocations, type SourceMap } from './text-source.js';

const transition = /^([^[/]*?)(?:\s*\[([^\]]*)\])?(?:\s*\/\s*(.*))?$/;

/** UML 2.5.1 §14.2.4.8 distinguishes the trigger, guard and effect. */
export function stateTransition(caption: string | undefined): Pick<DiagramEdge, 'trigger' | 'guard' | 'effect'> {
  if (!caption) return {};
  const fields = transition.exec(caption);
  if (!fields) return { trigger: caption };
  const trigger = fields[1]?.trim();
  const guard = fields[2]?.trim();
  const effect = fields[3]?.trim();
  return { ...(trigger && { trigger }), ...(guard && { guard }), ...(effect && { effect }) };
}

export function orderStateNodes(nodes: readonly DiagramNode[], declarations: ReadonlySet<number>, sourceMap: SourceMap): DiagramNode[] {
  // Explicit State declarations precede inferred vertices in the compiled
  // model. Keep the inferred vertices and their generated IDs in source order.
  const order = [...declarations, ...Array.from(nodes.keys()).filter(index => !declarations.has(index))];
  reorderIndexedLocations(sourceMap, 'nodes', order);
  return order.map(index => nodes[index]!);
}
