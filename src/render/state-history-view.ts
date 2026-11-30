import { graphViewEdgeHidden, type GraphView } from '../graph-view.js';
import { NodeSchema, type DiagramEdge } from '../model.js';

type HistoryDepth = NonNullable<DiagramEdge['sourceHistory']>;

/** UML 2.5.1 §14.2.3.4.4 gives History pseudostates Region semantics.
 * Draw composite selectors on their owning State without creating
 * semantic vertices or changing the authored transition endpoints.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function projectStateHistory(view: GraphView): GraphView {
  const { diagram } = view;
  if (diagram.type !== 'state' || !diagram.edges.some(edge => edge.sourceHistory || edge.targetHistory)) return view;
  const ids = new Set(diagram.nodes.map(node => node.id));
  const owners = new Set<string>();
  const symbols = new Map<string, string>();
  const glyphs: typeof diagram.nodes = [];
  const symbol = (owner: string, depth: HistoryDepth) => {
    const key = JSON.stringify([owner, depth]);
    const existing = symbols.get(key);
    if (existing) return existing;
    let id = 'inkstick-history-' + symbols.size;
    while (ids.has(id)) id += '-view';
    ids.add(id);
    owners.add(owner);
    symbols.set(key, id);
    glyphs.push(NodeSchema.parse({ id, kind: depth === 'deep' ? 'deep-history' : 'history', parent: owner }));
    return id;
  };
  const edges = diagram.edges.map(edge => {
    if ((!edge.sourceHistory && !edge.targetHistory) || graphViewEdgeHidden(edge, view)) return edge;
    return { ...edge,
      ...(edge.sourceHistory && { from: symbol(edge.from, edge.sourceHistory) }),
      ...(edge.targetHistory && { to: symbol(edge.to, edge.targetHistory) }),
    };
  });
  if (!glyphs.length) return view;
  const nodes = diagram.nodes.map(node => owners.has(node.id) && node.regionLayout === undefined
    ? { ...node, regionLayout: 'stacked' as const } : node);
  return { ...view, diagram: { ...diagram, nodes: [...nodes, ...glyphs], edges } };
}
