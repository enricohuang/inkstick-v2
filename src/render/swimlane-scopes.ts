import type { DiagramNode, GraphDiagram } from '../model.js';
import type { Point } from './canvas.js';
import type { GraphLayout } from './graph.js';

interface ScopedEdge {
  index: number;
  edge: GraphDiagram['edges'][number];
}

export interface MeasuredSwimlaneScope {
  width: number;
  height: number;
  origin: Point;
  layout: GraphLayout;
  edgeIndexes: number[];
}

/** A measurable lane cell has one outside footprint. Run the existing
 * compound layout inside that footprint, then lift its real vertices,
 * captions and routes into the arranged lane together. */
export async function measureSwimlaneScopes(
  diagram: GraphDiagram, cells: ReadonlyMap<string, string>, place: (diagram: GraphDiagram) => Promise<GraphLayout>,
  shared: ReadonlyMap<string, MeasuredSwimlaneScope>,
): Promise<Map<string, MeasuredSwimlaneScope>> {
  const roots = new Set([...cells].flatMap(([id, root]) => id === root || shared.has(root) ? [] : [root]));
  const scopes = new Map<string, MeasuredSwimlaneScope>();
  if (!roots.size) return scopes;
  const members = new Map([...roots].map(id => [id, [] as DiagramNode[]]));
  const relationships = new Map([...roots].map(id => [id, [] as ScopedEdge[]]));
  for (const node of diagram.nodes) {
    const root = cells.get(node.id);
    if (root) members.get(root)?.push(node.id === root ? { ...node, parent: undefined } : node);
  }
  diagram.edges.forEach((edge, index) => {
    const from = cells.get(edge.from);
    const to = cells.get(edge.to);
    if (from && from === to) relationships.get(from)?.push({ edge, index });
  });
  for (const [root, nodes] of members) {
    const edges = relationships.get(root)!;
    const layout = await place({
      ...diagram, swimlanes: undefined, nodes, edges: edges.map(({ edge }) => edge),
      conditionalChains: diagram.conditionalChains?.filter(chain => chain.decisions.every(id => cells.get(id) === root)),
    });
    const bounds = [...layout.nodes, ...(layout.annotations ?? []), ...layout.edges.flatMap(edge => edge.labels)];
    const points = [...layout.edges, ...(layout.noteLinks ?? [])].flatMap(edge => edge.points);
    const x = Math.min(...bounds.map(row => row.x), ...points.map(point => point.x));
    const y = Math.min(...bounds.map(row => row.y), ...points.map(point => point.y));
    const width = Math.max(...bounds.map(row => row.x + row.width), ...points.map(point => point.x)) - x;
    const height = Math.max(...bounds.map(row => row.y + row.height), ...points.map(point => point.y)) - y;
    scopes.set(root, { width, height, origin: { x, y }, layout, edgeIndexes: edges.map(({ index }) => index) });
  }
  return scopes;
}
