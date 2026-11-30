import type { ElkExtendedEdge, ElkNode, ElkPoint } from 'elkjs/lib/elk-api.js';
import type { PlacedEdgeLabel } from './graph.js';
import type { RelationshipNameMetrics } from './relationship-labels.js';
import { expanded, overlaps, routeOrthogonal, simplifyRoute, type Rectangle } from './orthogonal-routing.js';

const middle = (box: Rectangle) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

function face(box: Rectangle, axis: 'x' | 'y', sign: number, lead = 4) {
  const point = middle(box);
  point[axis] += sign * (axis === 'x' ? box.width : box.height) / 2;
  return { point, approach: { ...point, [axis]: point[axis] + sign * lead } };
}

/** The Java bridge supplies measured positions. Route on Inkstick's
 * geometry so the two drawing styles share semantic endpoint reception. */
function routeEdge(source: Rectangle, target: Rectangle, obstacles: Rectangle[], lead?: number): ElkPoint[] {
  if (source === target) {
    const a = face(source, 'x', 1), b = face(source, 'y', -1);
    const right = a.point.x + 16, top = b.point.y - 16;
    return [a.point, { x: right, y: a.point.y }, { x: right, y: top }, { x: b.point.x, y: top }, b.point];
  }
  const from = middle(source), to = middle(target);
  const axis = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y) ? 'x' : 'y';
  const cross = axis === 'x' ? 'y' : 'x';
  for (const choice of [axis, cross] as const) {
    const sign = to[choice] >= from[choice] ? 1 : -1;
    const a = face(source, choice, sign, lead), b = face(target, choice, -sign, lead);
    const path = routeOrthogonal(a.approach, b.approach, obstacles);
    if (path) return simplifyRoute([a.point, ...path, b.point]);
  }
  return [face(source, axis, to[axis] >= from[axis] ? 1 : -1).point,
    face(target, axis, to[axis] >= from[axis] ? -1 : 1).point];
}

export function routeMeasuredEdges(edges: readonly ElkExtendedEdge[], children: readonly ElkNode[]): ElkExtendedEdge[] {
  const boxes = new Map(children.map(node => [node.id, { x: node.x ?? 0, y: node.y ?? 0,
    width: node.width ?? 0, height: node.height ?? 0 }]));
  return edges.map(edge => {
    const source = boxes.get(edge.sources[0]!)!, target = boxes.get(edge.targets[0]!)!;
    const obstacles = [...boxes.values()].filter(box => box !== source && box !== target).map(box => expanded(box, 4));
    const points = routeEdge(source, target, obstacles);
    const start = points[0]!, end = points.at(-1)!;
    const midpoint = Math.floor((points.length - 1) / 2);
    const a = points[midpoint]!, b = points[midpoint + 1]!;
    return { ...edge, sections: [{ id: edge.id + '-section', startPoint: start, endPoint: end, bendPoints: points.slice(1,-1) }],
      labels: edge.labels?.map(label => ({ ...label,
        x: (a.x + b.x - (label.width ?? 0)) / 2,
        y: (a.y + b.y - (label.height ?? 0)) / 2,
      })) };
  });
}


export function relationshipRouteMiddle(points: readonly ElkPoint[]): ElkPoint {
  const middle = Math.floor((points.length - 1) / 2);
  const a = points[middle]!, b = points[middle + 1]!;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** The route is measured from positioned rectangles after the rank pass. */
export function routeIndependentEdge(source: Rectangle, target: Rectangle, obstacles: readonly Rectangle[], lead?: number): ElkPoint[] {
  const points = routeEdge(source, target, obstacles.map(box => expanded(box, 4)), lead);
  const [a, b] = points;
  if (points.length === 2 && a!.x !== b!.x && a!.y !== b!.y)
    return [a!, { x: b!.x, y: a!.y }, b!];
  return points;
}

export function routeIndependentLabel(
  points: readonly ElkPoint[], label: RelationshipNameMetrics | undefined, obstacles: readonly Rectangle[],
): PlacedEdgeLabel[] {
  if (!label) return [];
  const segments = points.slice(1).map((end, index) => ({ start: points[index]!, end }));
  const length = ({ start, end }: typeof segments[number]) => Math.abs(start.x - end.x) + Math.abs(start.y - end.y);
  segments.sort((a, b) => length(b) - length(a));
  const a = segments[0]!.start, b = segments[0]!.end;
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  const candidates = a.y === b.y
    ? [{ x: x - label.width / 2, y: y - label.height - 6 }, { x: x - label.width / 2, y: y + 6 }]
    : [{ x: x + 6, y: y - label.height / 2 }, { x: x - label.width - 6, y: y - label.height / 2 }];
  const position = candidates.find(point => point.x >= 0 && point.y >= 0 &&
    !obstacles.some(box => overlaps({ ...label, ...point }, box))) ?? candidates[0]!;
  return [{ ...label, x: Math.max(position.x, 0), y: Math.max(position.y, 0), position: 'center' }];
}
