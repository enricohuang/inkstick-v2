import type { Point } from './canvas.js';
import type { GraphLayout, PlacedEdge } from './graph.js';
import { expanded, segmentCrossesBox, type Rectangle } from './orthogonal-routing.js';
import type { RendererName } from './backend.js';
import { placeParallelShafts } from './parallel-arrows.js';
import { clearFilletRadii } from './route-fillets.js';

type RetainedPoint = { point: Point; fixed: boolean };

const delta = (from: Point, to: Point) => ({ x: to.x - from.x, y: to.y - from.y });
const spanLength = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y);
const atFraction = (a: Point, b: Point, fraction: number): Point =>
  ({ x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction });
const samePoint = (a: Point, b: Point) => spanLength(a, b) < 1e-7;

function project(point: Point, a: Point, b: Point): number {
  const lead = delta(a, b), offset = delta(a, point);
  const denominator = lead.x * lead.x + lead.y * lead.y;
  return denominator === 0 ? 0 : Math.max(0, Math.min(1, (offset.x * lead.x + offset.y * lead.y) / denominator));
}

/** Protect the route to each drawn terminal, every annotation contact,
 * and the original straight run carrying each caption. */
function keepRouteContacts({ points, labels }: PlacedEdge, attachments: readonly Point[]): RetainedPoint[] {
  const labelRuns = new Set<number>();
  for (const label of labels) {
    const center = { x: label.x + label.width / 2, y: label.y + label.height / 2 };
    let nearest = { index: 0, distance: Infinity };
    for (const [index, b] of points.slice(1).entries()) {
      const a = points[index]!;
      const distance = spanLength(center, atFraction(a, b, project(center, a, b)));
      if (distance < nearest.distance) nearest = { index, distance };
    }
    labelRuns.add(nearest.index);
  }
  const path: RetainedPoint[] = [];
  const append = (point: Point, fixed: boolean) => {
    const prior = path.at(-1);
    if (prior && samePoint(prior.point, point)) prior.fixed ||= fixed;
    else path.push({ point, fixed });
  };
  for (const [index, b] of points.slice(1).entries()) {
    const a = points[index]!;
    const length = spanLength(a, b);
    const initial = index === 0, final = index === points.length - 2;
    const caption = labelRuns.has(index);
    append(a, initial || caption);
    if (length > 1e-7) {
      const contacts = attachments.flatMap(point => {
        const progress = project(point, a, b);
        return samePoint(point, atFraction(a, b, progress)) ? [{ point, progress }] : [];
      });
      const lead = Math.min(24 / length, 1 / 3);
      if (initial) contacts.push({ point: atFraction(a, b, lead), progress: lead });
      if (final) contacts.push({ point: atFraction(a, b, 1 - lead), progress: 1 - lead });
      contacts.sort((left, right) => left.progress - right.progress).forEach(({ point }) => append(point, true));
    }
    append(b, final || caption);
  }
  return path;
}

function graphRoutingConstraints(layout: GraphLayout) {
  const nodes = new Map(layout.nodes.map(node => [node.node.id, node]));
  const labels = layout.edges.flatMap(edge => edge.labels);
  const fixedInk: Rectangle[] = [
    ...layout.nodes.flatMap(node => node.ports.flatMap(port => [port, ...(port.caption ? [port.caption] : [])])),
    ...(layout.qualifiers ?? []), ...labels,
  ];
  for (const { notePointer } of layout.nodes) if (notePointer) {
    const points = [notePointer.tip, ...notePointer.base];
    const x = Math.min(...points.map(point => point.x)), y = Math.min(...points.map(point => point.y));
    fixedInk.push({ x, y, width: Math.max(...points.map(point => point.x)) - x, height: Math.max(...points.map(point => point.y)) - y });
  }
  const retained = new Map<number, Point[]>();
  for (const { edgeIndex, point } of layout.noteAnchors ?? []) {
    const points = retained.get(edgeIndex) ?? [];
    points.push(point);
    retained.set(edgeIndex, points);
  }
  for (const { edgeIndex, points } of [...layout.noteLinks ?? [], ...layout.associationClassLinks ?? []]) {
    if (!points[0]) continue;
    const contacts = retained.get(edgeIndex) ?? [];
    contacts.push(points[0]);
    retained.set(edgeIndex, contacts);
  }
  for (const group of layout.inheritanceGroups ?? []) {
    for (const { edgeIndex } of group.members) {
      const contacts = retained.get(edgeIndex) ?? [];
      contacts.push(group.junction);
      retained.set(edgeIndex, contacts);
    }
  }
  const glyphs = layout.interfaceGlyphs ?? [];
  const assembly = new Set(glyphs.map(glyph => glyph.edgeIndex));
  const obstacles = ({ edge }: PlacedEdge, index: number, pen: number) => {
    const ancestors = new Set<string>();
    for (const end of [edge.from, edge.to]) {
      for (let ancestor = nodes.get(end.split('.', 1)[0]!)?.node.parent; ancestor; ancestor = nodes.get(ancestor)?.node.parent)
        ancestors.add(ancestor);
    }
    const boxes: Rectangle[] = [...fixedInk, ...glyphs.filter(glyph => glyph.edgeIndex !== index).map(glyph => glyph.bounds)];
    for (const node of layout.nodes) {
      if (node.lane) {
        boxes.push(node.lane.columns ? { ...node, height: node.lane.headerSize } : { ...node, width: node.lane.headerSize });
      } else if (ancestors.has(node.node.id) || node.regionArea) {
        if (node.headerHeight) boxes.push({ ...node, height: node.headerHeight });
      } else boxes.push(node);
    }
    return boxes.map(box => expanded(box, 5 + pen / 2));
  };
  return { obstacles, retained, assembly };
}

/** PlantUML “Layout Engines and Options”, polyline. Keep original
 * terminal tangents and retain constrained segments when a direct run
 * intersects measured ink. Each shortcut changes drawing geometry only.
 * https://plantuml.com/layout-engines
 * https://graphviz.org/docs/attrs/splines/ */
export function preparePolylineGraph(layout: GraphLayout): void {
  const { obstacles, retained, assembly } = graphRoutingConstraints(layout);
  for (const [index, placed] of layout.edges.entries()) {
    const { edge, points } = placed;
    // Assembly cuts address part of a straight run and parallel slots
    // need their own stroke envelopes. Keep those established routes.
    if (points.length < 3 || placed.derived || edge.interfaces || edge.style?.parallel || assembly.has(index)) continue;
    const bounds = obstacles(placed, index, edge.style?.width ?? (edge.style?.line === 'bold' ? 4 : 2));
    const route = keepRouteContacts(placed, retained.get(index) ?? []);
    const shortened: Point[] = [];
    for (let at = 0; at < route.length;) {
      const point = route[at]!.point;
      shortened.push(point);
      if (at === route.length - 1) break;
      let limit = at + 1;
      while (limit < route.length - 1 && !route[limit]!.fixed) limit++;
      while (limit > at + 1 && bounds.some(box => segmentCrossesBox(point, route[limit]!.point, box))) limit--;
      at = limit;
    }
    placed.points = shortened;
  }
}

export function prepareSplineGraph(layout: GraphLayout, renderer: RendererName): void {
  const { obstacles, retained, assembly } = graphRoutingConstraints(layout);
  for (const [index, placed] of layout.edges.entries()) {
    const { edge, points } = placed;
    if (points.length < 3 || placed.derived || edge.interfaces || assembly.has(index)) continue;
    const contacts = retained.get(index) ?? [];
    const width = edge.style?.width ?? (edge.style?.line === 'bold' ? 4 : 2);
    placed.cornerRadii = clearFilletRadii(points, obstacles(placed, index, width), contacts);
    const shafts = placeParallelShafts(edge, points, renderer);
    if (shafts) placed.shaftCornerRadii = shafts.map(shaft =>
      clearFilletRadii(shaft.points, obstacles(placed, index, shaft.width), contacts));
  }
}
