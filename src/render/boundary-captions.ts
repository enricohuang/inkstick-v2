import type { DiagramNode, GraphDiagram, Port } from '../model.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { expanded, overlaps, segmentCrossesBox, type Rectangle } from './orthogonal-routing.js';
import type { RelationshipNameMetrics } from './relationship-labels.js';

type Insets = Record<Port['side'], number>;
const captionGap = 10;

export const boundaryParentIndex = (nodes: readonly DiagramNode[]) => new Map(nodes.map(node => [node.id, node.parent]));

export function insideBoundaryOwner(parents: ReadonlyMap<string, string | undefined>, endpoint: string, owner: string): boolean {
  let parent = parents.get(endpoint.split('.', 1)[0]!);
  while (parent && parent !== owner) parent = parents.get(parent);
  return parent !== undefined;
}

/** Reserve measured ink before a provider packs the owner's children.
 * A boundary anchor from PlantUML Deployment “Port [port, portIn,
 * portOut]” can connect within its scope. The caption for such a route
 * shares that scope, including a virtual frame whose outline is hidden.
 * https://plantuml.com/deployment-diagram#76402ab93d6541bf */
export function boundaryCaptionPlan(diagram: GraphDiagram, captions: readonly (RelationshipNameMetrics | undefined)[]) {
  const insets = new Map<string, Insets>();
  const localLabels = new Set<number>();
  const anchors = new Map<string, { owner: string; side: Port['side'] }>(diagram.nodes.flatMap(owner => owner.ports.filter(port => port.notation === 'boundary')
    .map(port => [`${owner.id}.${port.id}`, { owner: owner.id, side: port.side }] as const)));
  if (!anchors.size) return { insets, localLabels };
  const parents = boundaryParentIndex(diagram.nodes);
  for (const [index, edge] of diagram.edges.entries()) {
    const caption = captions[index];
    if (!caption || edge.labelPlacement === 'node' || edge.style?.hidden) continue;
    for (const end of ['from', 'to'] as const) {
      const anchor = anchors.get(edge[end]);
      if (!anchor || !insideBoundaryOwner(parents, edge[end === 'from' ? 'to' : 'from'], anchor.owner)) continue;
      localLabels.add(index);
      const { side, owner } = anchor;
      const padding = insets.get(owner) ?? { north: 0, south: 0, west: 0, east: 0 };
      const width = Math.ceil(caption.width + 3 * captionGap);
      const height = Math.ceil(caption.height + 3 * captionGap);
      if (side === 'north' || side === 'south') {
        padding[side] = Math.max(padding[side], height);
        padding.west = Math.max(padding.west, width);
        padding.east = Math.max(padding.east, width);
      } else {
        padding[side] = Math.max(padding[side], width);
        padding.north = Math.max(padding.north, height);
        padding.south = Math.max(padding.south, height);
      }
      insets.set(owner, padding);
    }
  }
  return { insets, localLabels };
}

export function fitBoundaryCaption(route: PlacedEdge, owner: PlacedNode, obstacles: readonly Rectangle[]): void {
  if (route.edge.labelPlacement === 'node' || route.edge.style?.hidden) return;
  const segments = route.points.slice(1).map((point, index) => [route.points[index]!, point] as const);
  for (const label of route.labels) {
    if (label.position !== 'center') continue;
    const left = owner.x + captionGap;
    const top = owner.y + owner.headerHeight + captionGap;
    const right = owner.x + owner.width - captionGap - label.width;
    const bottom = owner.y + owner.height - captionGap - label.height;
    const fits = (x: number, y: number): boolean => {
      const box = { ...label, x, y };
      return x >= left && x <= right && y >= top && y <= bottom &&
        !obstacles.some(obstacle => overlaps(expanded(box, 4), obstacle)) &&
        !segments.some(([a, b]) => segmentCrossesBox(a, b, expanded(box, 2)));
    };
    if (fits(label.x, label.y)) continue;
    const candidates = segments.flatMap(([a, b]) => {
      const x = (a.x + b.x) / 2 - label.width / 2;
      const y = (a.y + b.y) / 2 - label.height / 2;
      return a.y === b.y ? [
        { x, y: a.y + captionGap }, { x, y: a.y - captionGap - label.height },
      ] : [
        { x: a.x + captionGap, y }, { x: a.x - captionGap - label.width, y },
      ];
    });
    candidates.push({ x: left, y: top }, { x: right, y: top }, { x: left, y: bottom }, { x: right, y: bottom });
    const best = candidates.map(({ x, y }) => ({ x: Math.max(left, Math.min(right, x)), y: Math.max(top, Math.min(bottom, y)) }))
      .filter(({ x, y }) => fits(x, y))
      .sort((a, b) => Math.hypot(a.x - label.x, a.y - label.y) - Math.hypot(b.x - label.x, b.y - label.y))[0];
    if (best) Object.assign(label, best);
  }
}
