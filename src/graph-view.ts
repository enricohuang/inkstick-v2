import type { DiagramEdge, GraphDiagram } from './model.js';
import { matchesPortViewSelector, matchesViewSelector } from './view-selectors.js';

export interface GraphView {
  diagram: GraphDiagram;
  hidden: ReadonlySet<string>;
}

const ownerId = (endpoint: string) => endpoint.split('.', 1)[0]!;

export function graphViewEdgeHidden(edge: DiagramEdge, view: GraphView): boolean {
  const hidden = (endpoint: string) => view.hidden.has(endpoint) || view.hidden.has(ownerId(endpoint));
  return view.hidden.size > 0 && (hidden(edge.from) || hidden(edge.to));
}

/** PlantUML Class “Hide classes” gives hide and remove separate state.
 * Keep hidden elements available to layout. Removal changes only the
 * drawing graph. Descendants follow their removed owner, and a retained
 * object's empty scope keeps its frame. See UML 2.5.1 §12.2.4.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function projectGraphView(source: GraphDiagram): GraphView {
  const hidden = new Set<string>();
  const removed = new Set<string>();
  const removedEdges = new Set<DiagramEdge>();
  for (const rule of source.viewRules ?? []) {
    if (rule.area !== 'element') continue;
    const removal = rule.action === 'remove' || rule.action === 'restore';
    const selected = removal ? removed : hidden;
    const active = rule.action === 'hide' || rule.action === 'remove';
    const setSelection = (key: string) => {
      if (active) selected.add(key);
      else selected.delete(key);
    };
    for (const node of source.nodes) {
      if (matchesViewSelector(node, rule.selector)) setSelection(node.id);
      for (const port of node.ports) {
        if (matchesPortViewSelector(node.id, port, rule.selector)) setSelection(`${node.id}.${port.id}`);
      }
    }
    if (removal && rule.selector.kind === 'stereotype') {
      const name = rule.selector.value;
      for (const edge of source.edges) {
        if (!edge.styleClasses?.includes(name)) continue;
        if (active) removedEdges.add(edge);
        else removedEdges.delete(edge);
      }
    }
  }
  if (!removed.size && !removedEdges.size) return { diagram: source, hidden };

  const children = new Map<string, string[]>();
  for (const { id, parent } of source.nodes) {
    if (!parent) continue;
    const list = children.get(parent);
    if (list) list.push(id);
    else children.set(parent, [id]);
  }
  // Set iteration also visits the descendants appended during this walk.
  // Retained siblings do not affect the removal order.
  for (const parent of removed) {
    for (const child of children.get(parent) ?? []) removed.add(child);
  }
  const keep = (endpoint: string) => !removed.has(endpoint) && !removed.has(ownerId(endpoint));
  const nodes = source.nodes.filter(node => keep(node.id)).map(node => {
    const formerChildren = children.get(node.id);
    const emptyScope = formerChildren?.every(child => removed.has(child)) && !node.container;
    const ports = node.ports.filter(port => keep(`${node.id}.${port.id}`));
    return emptyScope || ports.length !== node.ports.length
      ? { ...node, ports, ...(emptyScope && { container: true as const }) }
      : node;
  });
  const visibleRelationships = new Set(source.edges.flatMap(edge => edge.id &&
    keep(edge.from) && keep(edge.to) && !removedEdges.has(edge) ? [edge.id] : []));
  const edges = source.edges.filter(edge => !removedEdges.has(edge) && keep(edge.from) &&
    (edge.kind === 'association-class-binding' ? visibleRelationships.has(edge.to) : keep(edge.to)))
    .map(edge => edge.associationClass && !keep(edge.associationClass) ? { ...edge, associationClass: undefined } : edge);
  const swimlanes = source.swimlanes?.filter(keep);
  const diagram = { ...source, nodes, edges, ...(source.swimlanes && { swimlanes: swimlanes?.length ? swimlanes : undefined }) };
  return { diagram, hidden };
}
