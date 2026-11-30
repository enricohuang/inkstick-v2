import type { ElkExtendedEdge, ElkNode, ElkPoint } from 'elkjs/lib/elk-api.js';
import { placeMeasuredPorts, portTip } from './measured-ports.js';

interface Scope {
  node: ElkNode;
  parent?: Scope;
  requests: ElkExtendedEdge[];
}

interface LocatedBox extends ElkPoint { width: number; height: number }
const add = (a: ElkPoint, b: ElkPoint): ElkPoint => ({ x: a.x + b.x, y: a.y + b.y });
const middle = (a: ElkPoint, b: ElkPoint): ElkPoint => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const center = (box: LocatedBox): ElkPoint => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

function face(box: LocatedBox, toward: ElkPoint): ElkPoint {
  const origin = center(box);
  // A measurement-only relationship or association junction has no
  // border. A synthetic one-unit radius opens a visible gap between
  // its runs and any leader that terminates at the actual waypoint.
  if (box.width === 0 && box.height === 0) return origin;
  const dx = toward.x - origin.x, dy = toward.y - origin.y;
  const scale = Math.max(Math.abs(dx) / (box.width / 2 || 1), Math.abs(dy) / (box.height / 2 || 1));
  return scale ? { x: origin.x + dx / scale, y: origin.y + dy / scale } : { x: origin.x, y: box.y };
}

function ancestry(scope: Scope): Scope[] {
  const trail = [scope];
  while (scope.parent) {
    scope = scope.parent;
    trail.push(scope);
  }
  return trail.reverse();
}

/** Pack one measured scope at a time. A cross-scope edge supplies a
 * rank constraint between the two children in their shared scope. Its
 * route is later extended to the authored endpoints in the page frame.
 * https://graphviz.org/docs/layouts/dot/
 * https://graphviz.org/docs/attrs/rankdir/ */
export async function layoutMeasuredScopes(input: ElkNode, pack: (scope: ElkNode) => Promise<ElkNode>): Promise<ElkNode> {
  const scopes: Scope[] = [{ node: input, requests: [] }];
  for (let cursor = 0; cursor < scopes.length; cursor++) {
    const parent = scopes[cursor]!;
    for (const node of parent.node.children ?? []) scopes.push({ node, parent, requests: [] });
  }
  const byId = new Map(scopes.map(scope => [scope.node.id, scope]));
  const portOwners = new Map(scopes.flatMap(scope => scope.node.ports?.map(port => [port.id, scope.node.id] as const) ?? []));
  const ownerOf = (id: string) => portOwners.get(id) ?? id;
  const projected = new Map<string, { source: string; target: string }>();
  for (const edge of input.edges ?? []) {
    const source = ancestry(byId.get(ownerOf(edge.sources[0]!))!);
    const target = ancestry(byId.get(ownerOf(edge.targets[0]!))!);
    let index = 1;
    while (source[index] && source[index] === target[index]) index++;
    // Self-loops belong to the unit's own parent. For an edge between
    // ancestor and descendant there is no pair of siblings to rank.
    if (source.at(-1) === target.at(-1)) index--;
    const from = source[index]?.node.id;
    const to = target[index]?.node.id;
    if (from === undefined || to === undefined) continue;
    source[index - 1]!.requests.push({ ...edge, sources: [from], targets: [to] });
    projected.set(edge.id, { source: from, target: to });
  }
  const laid = new Map<string, ElkNode>();
  for (const { node, requests } of [...scopes].reverse()) {
    const children = node.children?.map(child => laid.get(child.id)!);
    if (!children?.length) {
      laid.set(node.id, placeMeasuredPorts(node));
      continue;
    }
    const layout = await pack({
      ...node, children, edges: requests,
      layoutOptions: { 'elk.direction': input.layoutOptions?.['elk.direction'] ?? 'DOWN', ...node.layoutOptions },
    });
    laid.set(node.id, placeMeasuredPorts({ ...layout, width: Math.max(layout.width ?? 0, node.width ?? 0),
      height: Math.max(layout.height ?? 0, node.height ?? 0) }));
  }
  const root = laid.get(input.id)!;
  const pending = [{ node: root, offset: { x: 0, y: 0 } }];
  const points = new Map<string, LocatedBox>();
  const ports = new Map<string, ElkPoint>();
  const routes = new Map<string, { edge: ElkExtendedEdge; origin: ElkPoint }>();
  for (let cursor = 0; cursor < pending.length; cursor++) {
    const { node, offset } = pending[cursor]!;
    const origin = add(offset, { x: node.x ?? 0, y: node.y ?? 0 });
    points.set(node.id, { ...origin, width: node.width ?? 0, height: node.height ?? 0 });
    for (const port of node.ports ?? []) ports.set(port.id, add(origin, portTip(port)));
    for (const edge of node.edges ?? []) routes.set(edge.id, { edge, origin });
    // Return only the original edges, all in the root coordinate frame.
    if (node !== root && node.children?.length) delete node.edges;
    for (const child of node.children ?? []) pending.push({ node: child, offset: origin });
  }
  return {
    ...root,
    edges: input.edges?.map(edge => {
      const from = edge.sources[0]!, to = edge.targets[0]!;
      const fromOwner = ownerOf(from), toOwner = ownerOf(to);
      const source = points.get(fromOwner)!;
      const target = points.get(toOwner)!;
      const path = routes.get(edge.id);
      const section = path?.edge.sections?.[0];
      const endpoints = projected.get(edge.id);
      const tail = section && path ? add(section.startPoint, path.origin) : face(source, center(target));
      const head = section && path ? add(section.endPoint, path.origin) : face(target, center(source));
      const reclip = (id: string, box: LocatedBox, point: ElkPoint, proxy?: string) =>
        proxy && (id !== proxy || byId.get(id)!.node.ports?.length) ? face(box, point) : point;
      const startPoint = ports.get(from) ?? reclip(fromOwner, source, tail, endpoints?.source);
      const endPoint = ports.get(to) ?? reclip(toOwner, target, head, endpoints?.target);
      const bendPoints = [
        ...(startPoint === tail ? [] : [tail]),
        ...(section?.bendPoints?.map(point => add(point, path!.origin)) ?? []),
        ...(endPoint === head ? [] : [head]),
      ];
      const labels = path && section ? path.edge.labels?.map(label => ({ ...label,
        x: path.origin.x + (label.x ?? 0), y: path.origin.y + (label.y ?? 0) }))
        : edge.labels?.map(label => { const mid = middle(tail, head); return { ...label,
          x: mid.x - (label.width ?? 0) / 2, y: mid.y - (label.height ?? 0) / 2 }; });
      return { ...edge, sections: [{ id: edge.id + '-section', startPoint, endPoint, bendPoints }], labels };
    }),
  };
}
