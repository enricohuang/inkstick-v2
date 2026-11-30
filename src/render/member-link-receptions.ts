import { selectedMember } from '../members.js';
import type { Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { memberRowBand } from './members.js';
import { moveOrthogonalEnd } from './orthogonal-ends.js';
import { expanded, routeOrthogonal, simplifyRoute, type Rectangle } from './orthogonal-routing.js';
import type { PlacedQualifier } from './qualifiers.js';
import { classifierBody } from './templates.js';

type End = 'from' | 'to';
type Anchor = { point: Point; clear: Point };

function selectedRow(node: PlacedNode, selector: string | undefined) {
  if (selector === undefined) return;
  const row = selectedMember(node.node, selector, entry => memberRowBand(node, entry.key) !== undefined);
  return row && { key: row.key, ...memberRowBand(node, row.key)! };
}

function establishedEnd(points: readonly Point[], end: End): Anchor {
  const point = (end === 'from' ? points[0] : points.at(-1))!;
  const next = (end === 'from' ? points : [...points].reverse()).find(other => other.x !== point.x || other.y !== point.y) ?? point;
  const dx = next.x - point.x, dy = next.y - point.y;
  const clear = Math.abs(dx) >= Math.abs(dy)
    ? { x: point.x + 9 * Math.sign(dx), y: point.y }
    : { x: point.x, y: point.y + 9 * Math.sign(dy) };
  return { point, clear };
}

function clearRoute(source: Anchor, target: Anchor, obstacles: Rectangle[], waypoint?: Point): Point[] | undefined {
  const first = routeOrthogonal(source.clear, waypoint ?? target.clear, obstacles);
  if (!first) return;
  if (!waypoint) return simplifyRoute([source.point, ...first, target.point]);
  const second = routeOrthogonal(waypoint, target.clear, obstacles);
  if (second) return simplifyRoute([source.point, ...first, ...second, target.point]);
}

/** PlantUML Class, “Arrows from/to class members”. The visible row
 * provides a side reception and a small escape run. The ordered view
 * can expose a later matching row or no row at all. Qualifiers retain
 * precedence on their own end. The canonical ends stay whole owners.
 * https://plantuml.com/class-diagram */
export function placeMemberLinkReceptions(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[],
  qualifiers: readonly PlacedQualifier[], size: { width: number; height: number },
  waypoints: ReadonlyMap<number, Point>): void {
  if (!edges.some(({ edge }) => edge.fromMember !== undefined || edge.toMember !== undefined)) return;
  const byId = new Map(nodes.map(node => [node.node.id, node]));
  for (const [index, { edge, points, labels }] of edges.entries()) {
    if (points.length < 2 || edge.fromMember === undefined && edge.toMember === undefined) continue;
    const source = byId.get(edge.from.split('.', 1)[0]!), target = byId.get(edge.to.split('.', 1)[0]!);
    if (!source || !target) continue;
    const decorations = qualifiers.filter(qualifier => qualifier.edgeIndex === index);
    const sourceRow = decorations.some(item => item.end === 'from') ? undefined : selectedRow(source, edge.fromMember);
    const targetRow = decorations.some(item => item.end === 'to') ? undefined : selectedRow(target, edge.toMember);
    if (!sourceRow && !targetRow) continue;
    const self = source === target;
    const sameRow = Boolean(self && sourceRow && sourceRow.key === targetRow?.key);
    const anchors = (owner: PlacedNode, row: typeof sourceRow, end: End): Anchor[] => {
      if (!row) return [establishedEnd(points, end)];
      const body = classifierBody(owner);
      const side = self ? (edge.layout?.direction === 'left' ? -1 : 1)
        : (end === 'from' ? target.x >= source.x : source.x >= target.x) ? 1 : -1;
      const y = owner.y + row.top + row.height / 2 + (sameRow ? (end === 'from' ? -1 : 1) * Math.min(8, row.height / 4) : 0);
      return (self ? [side] : [side, -side]).map(sign => {
        const point = { x: owner.x + (sign > 0 ? body.width : 0), y };
        const clear = { x: sign > 0 ? owner.x + owner.width + 24 : owner.x - 24, y };
        return { point, clear };
      });
    };
    const tails = anchors(source, sourceRow, 'from'), heads = anchors(target, targetRow, 'to');
    const ancestors = new Set<string>();
    for (const owner of [source, target]) {
      for (let parent = owner.node.parent; parent; parent = byId.get(parent)?.node.parent) ancestors.add(parent);
    }
    const boxes = nodes.filter(node => !ancestors.has(node.node.id)).map(node => expanded(node, 4));
    const ornamentBoxes = [
      ...qualifiers.filter(qualifier => qualifier.edgeIndex !== index),
      ...nodes.flatMap(node => node.ports.flatMap(port => [port, ...(port.caption ? [port.caption] : [])])),
    ].map(box => expanded(box, 3));
    const obstacles = [...boxes, ...ornamentBoxes];
    const waypoint = waypoints.get(index);
    let best: { route: Point[]; score: number } | undefined;
    for (const [i, tail] of tails.entries()) for (const [j, head] of heads.entries()) {
      const route = clearRoute(tail, head, obstacles, waypoint) ?? clearRoute(tail, head, boxes, waypoint);
      if (!route) continue;
      const score = route.slice(1).reduce((sum, point, index) => sum + Math.abs(point.x - route[index]!.x) +
        Math.abs(point.y - route[index]!.y) + 20, (i + j) * 4);
      if (!best || score < best.score) best = { route, score };
    }
    if (best) points.splice(0, points.length, ...best.route);
    else {
      if (sourceRow) moveOrthogonalEnd(points, 'from', tails[0]!.point);
      if (targetRow) moveOrthogonalEnd(points, 'to', heads[0]!.point);
    }
    const longest = points.slice(1).map((point, i) => ({ a: points[i]!, b: point }))
      .sort(({ a, b }, { a: c, b: d }) => Math.hypot(c.x - d.x, c.y - d.y) - Math.hypot(a.x - b.x, a.y - b.y))[0];
    for (const label of labels) if (longest && label.position === 'center') {
      const { a, b } = longest;
      const horizontal = a.y === b.y;
      label.x = Math.max(8, horizontal ? (a.x + b.x - label.width) / 2 : a.x + 8);
      label.y = Math.max(8, horizontal ? a.y - label.height - 8 : (a.y + b.y - label.height) / 2);
      size.width = Math.max(size.width, Math.ceil(label.x + label.width + 12));
      size.height = Math.max(size.height, Math.ceil(label.y + label.height + 12));
    }
  }
}
