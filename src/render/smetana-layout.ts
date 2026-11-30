import type { ElkExtendedEdge, ElkNode, ElkPoint } from 'elkjs/lib/elk-api.js';
import { measuredLayoutSettings } from './measured-layout-settings.js';
import { portOutsets } from './measured-ports.js';
import { expanded, routeOrthogonal, simplifyRoute, type Rectangle } from './orthogonal-routing.js';
import { readSmetanaPositions, runSmetana, SmetanaError, smetanaIdentity, type SmetanaOptions } from './smetana-runtime.js';

const middle = (box: Rectangle) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const extent = (value: number) => Math.max(1, Math.ceil(value));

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

function placeEdges(edges: readonly ElkExtendedEdge[], children: readonly ElkNode[]): ElkExtendedEdge[] {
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

/** PlantUML Smetana supports TB and LR through the numeric Java bridge.
 * Reflect the other two arrangements after reading geometry so the
 * original connector endpoints and authored text order remain intact.
 * https://plantuml.com/smetana02
 * https://graphviz.org/docs/attrs/rankdir/ */
export function createSmetanaLayout(host?: SmetanaOptions) {
  let runtime: ReturnType<typeof smetanaIdentity> | undefined;
  let pending = Promise.resolve();
  async function place(input: ElkNode): Promise<ElkNode> {
    const { padding, direction, nodeSpacing, rankSpacing } = measuredLayoutSettings(input);
    const children = input.children ?? [], edges = input.edges ?? [];
    if (!children.length) return { ...input, width: padding.left + padding.right, height: padding.top + padding.bottom };
    if (!host) throw new SmetanaError('runtime', 'Smetana layout needs a host-supplied local runtime.');
    runtime ??= smetanaIdentity(host);
    const unitIds = new Map(children.map((node,index) => [node.id,index]));
    const boxes = children.map(node => {
      const { left,right,top,bottom } = portOutsets(node);
      return { left,top,width:extent((node.width ?? 0) + left + right),height:extent((node.height ?? 0) + top + bottom) };
    });
    const rank = direction === 'LEFT' || direction === 'RIGHT' ? 'LR' : 'TB';
    const request = ['inkstick-smetana 1', `graph ${rank} ${nodeSpacing} ${rankSpacing}`,
      ...boxes.map((box,index) => `node ${index} ${box.width} ${box.height}`),
      ...edges.map(edge => {
        const label = edge.labels?.[0];
        return `edge ${unitIds.get(edge.sources[0]!)} ${unitIds.get(edge.targets[0]!)}` +
          (label ? ` ${label.width ?? 0} ${label.height ?? 0}` : '');
      }), 'stop',''].join('\n');
    const { stdout } = await runSmetana(runtime, request);
    const result = readSmetanaPositions(stdout);
    if (result.points.size !== boxes.length) throw new SmetanaError('output', 'Smetana returned an unexpected measured-box count.');
    const placed = children.map((node,index) => {
      const point = result.points.get('unit'+index);
      if (!point) throw new SmetanaError('output', 'Smetana omitted a measured unit position.');
      const box = boxes[index]!;
      const x = (direction === 'LEFT' ? result.width - point.x : point.x) - box.width / 2 + box.left + padding.left;
      const y = (direction === 'UP' ? result.height - point.y : point.y) - box.height / 2 + box.top + padding.top;
      return { ...node, x, y };
    });
    return { ...input, width: result.width + padding.left + padding.right,
      height: result.height + padding.top + padding.bottom, children: placed, edges: placeEdges(edges, placed) };
  }
  return (input: ElkNode): Promise<ElkNode> => {
    // A nested State view can prepare disjoint scopes concurrently. One
    // scoped queue keeps their temporary JVMs bounded and halts on failure.
    const result = pending.then(() => place(input));
    pending = result.then(() => undefined);
    void pending.catch(() => undefined);
    return result;
  };
}
