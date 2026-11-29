import type { ElkPort } from 'elkjs/lib/elk-api.js';
import type { DiagramEdge, Direction, GraphDiagram } from '../model.js';
import type { PlacedNode } from './graph.js';

type End = 'from' | 'to';
type MapGeometry = Pick<PlacedNode, 'node' | 'width' | 'headerHeight' | 'mapTable'>;

export const mapEntryPortId = (index: number, end: End) => `map-entry-${index}-${end}`;

const opposite: Record<Direction, Direction> = { right: 'left', left: 'right', up: 'down', down: 'up' };

function rowSide(edge: DiagramEdge, end: End, flow: Direction): 'EAST' | 'WEST' {
  if (edge.from === edge.to) return edge.layout?.direction === 'left' ? 'WEST' : 'EAST';
  if (flow === 'left') return end === 'from' ? 'WEST' : 'EAST';
  return flow === 'right' && end === 'to' ? 'WEST' : 'EAST';
}

const edgePair = (from: string, to: string) => `${from}→${to}`;

/** PlantUML Object “Map table or associative array” binds a wire to
 * the row of a visible key. Fixed ELK ports keep the measured row center
 * at the chosen wall. They are routing coordinates and the diagram
 * stores only its UML ends and Map keys.
 * https://plantuml.com/object-diagram#map-table-or-associative-array
 * https://eclipse.dev/elk/reference/options/org-eclipse-elk-portConstraints.html
 * https://www.omg.org/spec/UML/2.5.1/PDF (§§9.8 and 11.5) */
export function mapEntryPorts(diagram: GraphDiagram, nodes: readonly MapGeometry[], direction: Direction) {
  const maps = new Map(nodes.filter(node => node.mapTable).map(node => [node.node.id, node]));
  const byOwner = new Map<string, ElkPort[]>();
  const ids = new Set<string>();
  if (!maps.size || !diagram.edges.some(edge => edge.fromEntry !== undefined || edge.toEntry !== undefined))
    return { byOwner, ids };
  const order = new Map(nodes.map((node, index) => [node.node.id, index]));
  const pairs = new Map(diagram.edges.map(edge => [edgePair(edge.from, edge.to), edge]));
  for (const [index, edge] of diagram.edges.entries()) {
    const reverse = edge.from !== edge.to ? pairs.get(edgePair(edge.to, edge.from)) : undefined;
    // Both directions of a pair share the gap between placed tables.
    // A specified direction fixes that gap. Authored node order settles
    // the two-edge cycle when neither direction was specified.
    const cycleFlow = reverse?.layout ? opposite[reverse.layout.direction]
      : reverse && (order.get(edge.from) ?? 0) < (order.get(edge.to) ?? 0) ? opposite[direction] : direction;
    const flow = edge.layout?.direction ?? cycleFlow;
    for (const end of ['from', 'to'] as const) {
      const key = end === 'from' ? edge.fromEntry : edge.toEntry;
      if (key === undefined) continue;
      const owner = maps.get(edge[end]);
      const row = owner?.mapTable?.rows.find(entry => entry.key === key);
      if (!owner || !row) continue;
      const id = mapEntryPortId(index, end);
      const side = rowSide(edge, end, flow);
      const sameRowLoop = edge.from === edge.to && edge.fromEntry === edge.toEntry;
      const loopSpacing = sameRowLoop ? (end === 'from' ? -1 : 1) * Math.min(8, row.height / 4) : 0;
      const port: ElkPort = { id, x: side === 'EAST' ? owner.width : 0,
        y: owner.headerHeight + row.offset + row.height / 2 + loopSpacing,
        width: 0, height: 0, layoutOptions: { 'elk.port.side': side },
      };
      const existing = byOwner.get(owner.node.id);
      if (existing) existing.push(port);
      else byOwner.set(owner.node.id, [port]);
      ids.add(id);
    }
  }
  return { byOwner, ids };
}
