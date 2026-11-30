import type { ElkExtendedEdge, ElkNode, ElkPoint } from 'elkjs/lib/elk-api.js';
import { expanded, routeOrthogonal, simplifyRoute, type Rectangle } from './orthogonal-routing.js';

const middle = (box: Rectangle) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

function face(box: Rectangle, axis: 'x' | 'y', sign: number) {
  const point = middle(box);
  point[axis] += sign * (axis === 'x' ? box.width : box.height) / 2;
  return { point, approach: { ...point, [axis]: point[axis] + sign * 4 } };
}

/** The Java bridge supplies measured positions. Route on Inkstick's
 * geometry so the two drawing styles share semantic endpoint reception. */
function routeEdge(source: Rectangle, target: Rectangle, obstacles: Rectangle[]): ElkPoint[] {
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
    const a = face(source, choice, sign), b = face(target, choice, -sign);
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
