import type { DiagramEdge, DiagramNode } from './model.js';
import type { ClassifierLabels } from './text-classifier-labels.js';
import { reorderIndexedLocations, type SourceMap } from './text-source.js';

const symbolKinds = new Map<string, DiagramNode['kind']>([
  ['start', 'initial'], ['end', 'final'], ['choice', 'choice'], ['fork', 'fork'],
  ['join', 'join'], ['history', 'history'], ['history*', 'deep-history'],
]);

/** PlantUML State, “Stereotypes full example”, selects the named
 * symbol from the first group. Keep the semantic StateMachine
 * kinds separate from the display labels under UML 2.5.1 §§14.2.4.5–6.
 * https://plantuml.com/state-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function namedStateMarker(labels: ClassifierLabels | undefined): DiagramNode['kind'] | undefined {
  const first = labels?.groups[0];
  if (!first || labels?.spot && labels.spot.offset === first.contentOffset) return;
  const name = typeof first.label === 'string' ? first.label : first.label.name;
  return symbolKinds.get(name.toLowerCase());
}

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
  // Explicit States and visual frames precede inferred vertices. Keep the
  // inferred vertices and their generated IDs in source order.
  const order = [...declarations, ...Array.from(nodes.keys()).filter(index => !declarations.has(index))];
  reorderIndexedLocations(sourceMap, 'nodes', order);
  return order.map(index => nodes[index]!);
}
