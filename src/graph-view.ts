import type { DiagramEdge, DiagramNode, GraphDiagram, ViewRule } from './model.js';
import { associationBox } from './association-box.js';
import { matchesNodeViewRule, matchesPortViewSelector } from './view-selectors.js';

export interface GraphView {
  diagram: GraphDiagram;
  hidden: ReadonlySet<string>;
  maskedFrames: ReadonlySet<string>;
  noteAttachmentEdges?: ReadonlySet<string>;
  localNoteCallouts?: ReadonlyMap<string, string>;
  unlinkedAtRule: ReadonlyMap<ViewRule, ReadonlySet<string>>;
}

const ownerId = (endpoint: string) => endpoint.split('.', 1)[0]!;

export function graphViewEdgeHidden(edge: DiagramEdge, view: GraphView): boolean {
  const hidden = (endpoint: string) => view.hidden.has(endpoint) ||
    view.hidden.has(ownerId(endpoint)) || view.maskedFrames.has(ownerId(endpoint));
  return (view.hidden.size > 0 || view.maskedFrames.size > 0) && (hidden(edge.from) || hidden(edge.to));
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
    const box = associationBox(edge);
    if (box) mark(box);
  }
  for (const id of linked) eligible.delete(id);
  return eligible;
}

/** UML 2.5.1 §12.2.4 gives each Package its own presentation frame.
 * PlantUML Deployment “Packages and nested elements” supplies the
 * scoped source picture. Mask the full descendant set before restoring
 * frame outlines. A restored outline keeps its contents masked.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/deployment-diagram#f36f2582540e74f1 */
function maskHiddenScopes(source: GraphDiagram, nodes: readonly DiagramNode[], children: ReadonlyMap<string, readonly string[]>,
  hidden: Set<string>, maskedFrames: Set<string>): DiagramNode[] {
  for (const id of expandRemoved(hidden, children)) hidden.add(id);
  for (const node of nodes) {
    if (!hidden.has(node.id)) continue;
    for (const port of node.ports) hidden.add(`${node.id}.${port.id}`);
  }

  const originalParents = new Map(source.nodes.map(node => [node.id, node.parent]));
  const retained = new Set(nodes.map(node => node.id));
  const within = (endpoint: string, owner: string): boolean => {
    for (let parent = originalParents.get(ownerId(endpoint)); parent; parent = originalParents.get(parent)) {
      if (parent === owner) return true;
    }
    return false;
  };
  for (const { owner, when } of source.viewOptions?.retainHiddenFrames ?? []) {
    if (!hidden.has(owner) || !retained.has(owner)) continue;
    // Enclosure uses authored relationships before folding the contents.
    // The check also sees links incident to a nested Port.
    if (when === 'enclosed-content' && source.edges.some(edge => within(edge.from, owner) !== within(edge.to, owner))) continue;
    hidden.delete(owner);
    maskedFrames.add(owner);
  }

  const visible = nodes.filter(node => !hidden.has(node.id));
  const visibleIds = new Set(visible.map(node => node.id));
  return visible.map(node => {
    let parent = node.parent;
    while (parent && !visibleIds.has(parent)) parent = originalParents.get(parent);
    return parent === node.parent ? node : { ...node, parent };
  });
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
  const maskedFrames = new Set<string>();
  const view = { diagram: source, hidden, maskedFrames, unlinkedAtRule };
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
      if (matchesNodeViewRule(node, rule, snapshot?.has(node.id))) setSelection(node.id);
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
  const mask = source.viewOptions?.hiddenAncestors === 'mask' && hidden.size > 0;
  if (!removed.size && !removedEdges.size && !mask) return view;
  const childIndex = children ?? indexChildren(source);
  const removedInScope = expandRemoved(removed, childIndex);
  const retainedNodes = source.nodes.filter(node => !removedInScope.has(node.id));
  const visibleNodes = mask ? maskHiddenScopes(source, retainedNodes, childIndex, hidden, maskedFrames) : retainedNodes;
  const eligibleIds = new Set(visibleNodes.map(node => node.id));
  const visibleParents = new Set(visibleNodes.flatMap(node => node.parent ? [node.parent] : []));
  const keep = (endpoint: string) => eligibleIds.has(ownerId(endpoint)) && retainedEndpoint(endpoint, removedInScope);
  const nodes = visibleNodes.map(node => {
    const emptyScope = childIndex.has(node.id) && !visibleParents.has(node.id) && !node.container;
    const ports = node.ports.filter(port => keep(`${node.id}.${port.id}`));
    return emptyScope || ports.length !== node.ports.length
      ? { ...node, ports, ...(emptyScope && { container: true as const }) }
      : node;
  });
  const visibleRelationships = new Set(source.edges.flatMap(edge => edge.id &&
    keep(edge.from) && keep(edge.to) && !removedEdges.has(edge) ? [edge.id] : []));
  const edges = source.edges.filter(edge => !removedEdges.has(edge) && keep(edge.from) &&
    (edge.kind === 'association-class-binding' ? visibleRelationships.has(edge.to) : keep(edge.to)))
    .map(edge => {
      const box = associationBox(edge);
      return box && !keep(box) ? { ...edge, associationClass: undefined, associationAttachment: undefined } : edge;
    });
  const swimlanes = source.swimlanes?.filter(keep);
  const diagram = { ...source, nodes, edges, ...(source.swimlanes && { swimlanes: swimlanes?.length ? swimlanes : undefined }),
    ...(source.layoutGroups && { layoutGroups: source.layoutGroups.map(group => ({ members: group.members.filter(id => eligibleIds.has(id)) })) }),
  };
  return { ...view, diagram };
}
