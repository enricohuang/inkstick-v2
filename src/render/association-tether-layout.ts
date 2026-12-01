import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { DiagramEdge, GraphDiagram } from '../model.js';
import { routeMeasuredEdges } from './measured-edge-routes.js';
import { measuredLayoutSettings } from './measured-layout-settings.js';

type Axis = 'x' | 'y';
type Layout = NonNullable<DiagramEdge['layout']>;
type Hint = { earlier: string; later: string; axis: Axis; layout: Layout; tether: boolean };
type Box = { node: ElkNode; x: number; y: number; width: number; height: number };
const otherAxis: Record<Axis, Axis> = { x: 'y', y: 'x' };
const extent: Record<Axis, 'width' | 'height'> = { x: 'width', y: 'height' };
const end = (box: Box, axis: Axis) => box[axis] + box[extent[axis]];

/** Project the attachment's rank preferences onto the lowest common
 * scope of each endpoint and the box. ELK's measured scopes use the
 * same projection for cross-hierarchy routes. UML 2.5.1 §11.5.4 makes
 * the tether a contact with the relationship. Its layout hints apply
 * to the box and cannot reverse either semantic endpoint.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://eclipse.dev/elk/reference/options/org-eclipse-elk-hierarchyHandling.html */
export function associationTetherRanks(
  graph: GraphDiagram, root: ElkNode, ids: ReadonlyMap<string, string>,
): ReadonlyMap<string, readonly Hint[]> {
  const hints = new Map<string, Hint[]>();
  if (!graph.edges.some(({ associationAttachment: attachment }) => attachment?.layout && attachment.rankConstraint !== false))
    return hints;
  const paths = new Map<string, string[]>();
  const pending = [{ node: root, path: [root.id] }];
  for (const { node, path } of pending) {
    paths.set(node.id, path);
    for (const child of node.children ?? []) pending.push({ node: child, path: [...path, child.id] });
  }
  const pathTo = (endpoint: string) => paths.get(ids.get(endpoint.split('.', 1)[0]!)!);
  const add = (source: string, target: string, layout: Layout, tether: boolean) => {
    const from = pathTo(source), to = pathTo(target);
    if (!from || !to) return;
    let split = 1;
    while (from[split] !== undefined && from[split] === to[split]) split++;
    const sourceUnit = from[split], targetUnit = to[split];
    if (sourceUnit === undefined || targetUnit === undefined) return;
    const axis = layout.direction === 'left' || layout.direction === 'right' ? 'x' : 'y';
    const forward = layout.direction === 'right' || layout.direction === 'down';
    const [earlier, later] = forward ? [sourceUnit, targetUnit] : [targetUnit, sourceUnit];
    const scope = from[split - 1]!;
    const requests = hints.get(scope) ?? [];
    requests.push({ earlier, later, axis, layout, tether });
    hints.set(scope, requests);
  };
  for (const edge of graph.edges) {
    if (edge.layout && edge.rankConstraint !== false) add(edge.from, edge.to, edge.layout, false);
    const attachment = edge.associationAttachment;
    if (!attachment?.layout || attachment.rankConstraint === false) continue;
    add(edge.from, attachment.node, attachment.layout, true);
    if (edge.from !== edge.to) add(edge.to, attachment.node, attachment.layout, true);
  }
  return new Map([...hints].filter(([, requests]) => requests.some(request => request.tether)));
}

function hasPath(from: string, to: string, followers: ReadonlyMap<string, ReadonlyMap<string, number>>): boolean {
  const pending = [from];
  const visited = new Set<string>();
  for (const id of pending) {
    if (id === to) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const next of followers.get(id)?.keys() ?? []) pending.push(next);
  }
  return false;
}

function fitAxis(
  boxes: readonly Box[], requests: readonly Hint[], axis: Axis, minimum: number, step: number, clearance: number,
): void {
  const followers = new Map<string, Map<string, number>>();
  const counts = new Map(boxes.map(box => [box.node.id, 0]));
  // An explicit normal priority yields to a strong (or default) request.
  // Later requests take precedence when their prefix priorities match.
  for (const { earlier, later, layout } of requests.filter(request => request.axis === axis).reverse()
    .sort((a, b) => Number(a.layout.priority === 'normal') - Number(b.layout.priority === 'normal'))) {
    if (hasPath(later, earlier, followers)) continue;
    const gap = minimum + Math.max(0, (layout.length ?? 2) - 2) * step;
    const following = followers.get(earlier) ?? new Map<string, number>();
    if (!following.has(later)) counts.set(later, counts.get(later)! + 1);
    following.set(later, Math.max(gap, following.get(later) ?? 0));
    followers.set(earlier, following);
  }
  if (!followers.size) return;
  const byId = new Map(boxes.map(box => [box.node.id, box]));
  const ready = boxes.filter(box => counts.get(box.node.id) === 0);
  const placed: Box[] = [];
  const cross = otherAxis[axis];
  while (ready.length) {
    ready.sort((a, b) => a[axis] - b[axis]);
    const box = ready.shift()!;
    // Accept already positioned siblings. Growth on this axis must
    // leave room for their perpendicular overlap, even without a hint.
    if (box.width && box.height) for (const other of placed.sort((a, b) => a[axis] - b[axis])) {
      if (other.width && other.height && box[cross] < end(other, cross) && other[cross] < end(box, cross) &&
          box[axis] < end(other, axis) && other[axis] < end(box, axis))
        box[axis] = end(other, axis) + clearance;
    }
    placed.push(box);
    for (const [id, gap] of followers.get(box.node.id) ?? []) {
      const dependent = byId.get(id)!;
      dependent[axis] = Math.max(dependent[axis], end(box, axis) + gap);
      const remaining = counts.get(id)! - 1;
      counts.set(id, remaining);
      if (remaining === 0) ready.push(dependent);
    }
  }
}

export function fitAssociationTetherRanks(scope: ElkNode, requests: readonly Hint[], step: number): ElkNode {
  const children = scope.children ?? [];
  const boxes = children.map(node => ({ node, x: node.x ?? 0, y: node.y ?? 0, width: node.width ?? 0, height: node.height ?? 0 }));
  const { padding, rankSpacing, nodeSpacing } = measuredLayoutSettings(scope);
  const minimum = Math.max(rankSpacing, step + 36);
  fitAxis(boxes, requests, 'x', minimum, step, nodeSpacing);
  fitAxis(boxes, requests, 'y', minimum, step, nodeSpacing);
  if (!boxes.some(({ node, x, y }) => node.x !== x || node.y !== y)) return scope;
  const placed = boxes.map(({ node, x, y }) => ({ ...node, x, y }));
  return { ...scope, children: placed, edges: routeMeasuredEdges(scope.edges ?? [], placed),
    width: Math.max(scope.width ?? 0, ...boxes.map(box => end(box, 'x') + padding.right)),
    height: Math.max(scope.height ?? 0, ...boxes.map(box => end(box, 'y') + padding.bottom)) };
}
