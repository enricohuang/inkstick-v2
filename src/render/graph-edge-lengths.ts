import type { Direction, GraphDiagram } from '../model.js';
import type { Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';

type Axis = 'x' | 'y';
type LayerGap = { start: number; end: number; growth: number };
export const graphRankPadding = 36;

function vacantLayerGaps(nodes: readonly PlacedNode[], axis: Axis, extent: 'width' | 'height'): LayerGap[] {
  const roots = nodes.filter(node => node.depth === 0).sort((a, b) => a[axis] - b[axis]);
  const gaps: LayerGap[] = [];
  let occupiedUntil = roots[0]?.[axis] ?? 0;
  for (const node of roots) {
    if (node[axis] > occupiedUntil) gaps.push({ start: occupiedUntil, end: node[axis], growth: 0 });
    occupiedUntil = Math.max(occupiedUntil, node[axis] + node[extent]);
  }
  return gaps;
}

/** ELK Layered provides the measured root spacing and orthogonal routes.
 * https://eclipse.dev/elk/reference/options/org-eclipse-elk-layered-spacing-nodeNodeBetweenLayers.html
 * A logical length adds room only where the measured route needs it. Insert
 * the extra space between occupied rank intervals, so nested nodes, ports
 * and routing bends keep their existing alignment on each side of the gap. */
export function expandGraphEdgeLengths(
  diagram: GraphDiagram, direction: Direction, nodes: PlacedNode[], edges: PlacedEdge[], attachments: readonly { points: Point[] }[],
): { width: number; height: number } | undefined {
  const longer = edges.filter(({ edge }) => edge.rankConstraint !== false && (edge.layout?.length ?? 2) > 2 && edge.from !== edge.to);
  if (!longer.length) return;
  const horizontal = direction === 'right' || direction === 'left';
  const axis = horizontal ? 'x' : 'y';
  const extent = horizontal ? 'width' : 'height';
  const byId = new Map<string, PlacedNode>();
  for (const node of nodes) {
    byId.set(node.node.id, node);
    for (const port of node.ports) byId.set(`${node.node.id}.${port.id}`, node);
  }
  const gaps = vacantLayerGaps(nodes, axis, extent);
  for (const { edge, points } of longer) {
    const from = byId.get(edge.from), to = byId.get(edge.to);
    if (!from || !to || from === to || points.length < 2) continue;
    // Read the author's ends independently of their physical order.
    const [earlier, later] = from[axis] <= to[axis] ? [from, to] : [to, from];
    const start = earlier[axis] + earlier[extent];
    const end = later[axis];
    const available = gaps.filter(gap => gap.start >= start && gap.end <= end);
    const gap = available.at(-1);
    if (!gap) continue;
    const minimum = graphRankPadding + ((edge.layout?.length ?? 2) - 1) * diagram.spacing;
    const space = end - start + available.reduce((sum, gap) => sum + gap.growth, 0);
    gap.growth += Math.max(0, minimum - space);
  }
  const widened = gaps.filter(gap => gap.growth > 0);
  if (!widened.length) return;

  // Cut halfway between the original rank intervals. Every endpoint and
  // bend at the same coordinate receives the same displacement, which
  // preserves orthogonality. Captions share the stretch across their route.
  const displacement = (value: number) => widened.reduce((sum, gap) =>
    value >= (gap.start + gap.end) / 2 ? sum + gap.growth : sum, 0);
  for (const node of nodes) {
    const offset = displacement(node[axis]);
    node[axis] += offset;
    for (const port of node.ports) {
      port[axis] += offset;
      if (port.caption) port.caption[axis] += offset;
    }
  }
  for (const { points, labels } of edges) {
    if (!points.length) continue;
    const labelShift = (displacement(points[0]![axis]) + displacement(points.at(-1)![axis])) / 2;
    for (const label of labels) label[axis] += labelShift;
    for (const point of points) point[axis] += displacement(point[axis]);
  }
  for (const attachment of attachments) {
    for (const point of attachment.points) point[axis] += displacement(point[axis]);
  }
  const extra = widened.reduce((sum, gap) => sum + gap.growth, 0);
  return horizontal ? { width: extra, height: 0 } : { width: 0, height: extra };
}
