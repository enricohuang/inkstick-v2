import type { DiagramEdge, GraphDiagram, ViewRule } from './model.js';
import { matchesPortViewSelector, matchesViewSelector } from './view-selectors.js';

export interface GraphView {
  diagram: GraphDiagram;
  hidden: ReadonlySet<string>;
  unlinkedAtRule: ReadonlyMap<ViewRule, ReadonlySet<string>>;
}

const ownerId = (endpoint: string) => endpoint.split('.', 1)[0]!;

export function graphViewEdgeHidden(edge: DiagramEdge, view: GraphView): boolean {
  const hidden = (endpoint: string) => view.hidden.has(endpoint) || view.hidden.has(ownerId(endpoint));
  return view.hidden.size > 0 && (hidden(edge.from) || hidden(edge.to));
}

function indexChildren(diagram: GraphDiagram): Map<string, string[]> {
  const children = new Map<string, string[]>();
  for (const { id, parent } of diagram.nodes) {
    if (!parent) continue;
    const list = children.get(parent);
    if (list) list.push(id);
    else children.set(parent, [id]);
  }
  return children;
}

function expandRemoved(removed: ReadonlySet<string>, children: ReadonlyMap<string, readonly string[]>): ReadonlySet<string> {
  const scope = new Set(removed);
  // Set iteration visits descendants appended during the walk.
  for (const id of scope) {
    for (const child of children.get(id) ?? []) scope.add(child);
  }
  return scope;
}

const retainedEndpoint = (endpoint: string, removed: ReadonlySet<string>): boolean =>
  !removed.has(endpoint) && !removed.has(ownerId(endpoint));

/** PlantUML Class “Hide or Remove unlinked class” tests the graph present at
 * the ordered rule. Hidden routes retain connectivity. In UML 2.5.1
 * §§11.3.4 and 12.2.4, a Port is owned and a Package is a namespace.
 * A retained connection links the Port, its owner, and its scope.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
function unlinkedSnapshot(source: GraphDiagram, removed: ReadonlySet<string>, removedEdges: ReadonlySet<DiagramEdge>) {
  const parents = new Map(source.nodes.map(node => [node.id, node.parent]));
  const eligible = new Set(source.nodes.flatMap(node =>
    retainedEndpoint(node.id, removed) ? [node.id, ...node.ports.map(port => `${node.id}.${port.id}`).filter(port => !removed.has(port))] : []));
  const linked = new Set<string>();
  const mark = (endpoint: string) => {
    if (!eligible.has(endpoint)) return;
    const owner = ownerId(endpoint);
    if (owner !== endpoint) linked.add(endpoint);
    for (let id: string | undefined = owner; id && !linked.has(id); id = parents.get(id)) linked.add(id);
  };
  for (const edge of source.edges) {
    if (removedEdges.has(edge) || !eligible.has(edge.from) || !eligible.has(edge.to)) continue;
    mark(edge.from);
    mark(edge.to);
    if (edge.associationClass) mark(edge.associationClass);
  }
  for (const id of linked) eligible.delete(id);
  return eligible;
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
  const unlinkedAtRule = new Map<ViewRule, ReadonlySet<string>>();
  const view = { diagram: source, hidden, unlinkedAtRule };
  let children: Map<string, string[]> | undefined;
  for (const rule of source.viewRules ?? []) {
    const snapshot = rule.selector.kind === 'unlinked'
      ? unlinkedSnapshot(source, removed.size ? expandRemoved(removed, children ??= indexChildren(source)) : removed, removedEdges)
      : undefined;
    if (snapshot) unlinkedAtRule.set(rule, snapshot);
    if (rule.area !== 'element') continue;
    const removal = rule.action === 'remove' || rule.action === 'restore';
    const selected = removal ? removed : hidden;
    const active = rule.action === 'hide' || rule.action === 'remove';
    const setSelection = (key: string) => {
      if (active) selected.add(key);
      else selected.delete(key);
    };
    for (const node of source.nodes) {
      if (matchesViewSelector(node, rule.selector, snapshot?.has(node.id))) setSelection(node.id);
      for (const port of node.ports) {
        const endpoint = `${node.id}.${port.id}`;
        if (matchesPortViewSelector(node.id, port, rule.selector, snapshot?.has(endpoint))) setSelection(endpoint);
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
  if (!removed.size && !removedEdges.size) return view;
  const childIndex = children ?? indexChildren(source);
  const removedInScope = expandRemoved(removed, childIndex);
  const keep = (endpoint: string) => retainedEndpoint(endpoint, removedInScope);
  const nodes = source.nodes.filter(node => keep(node.id)).map(node => {
    const formerChildren = childIndex.get(node.id);
    const emptyScope = formerChildren?.every(child => removedInScope.has(child)) && !node.container;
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
  return { ...view, diagram };
}
