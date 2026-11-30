import type { DiagramEdge } from '../model.js';
import type { RendererName } from './backend.js';
import type { Point } from './canvas.js';
import { edgeShaftPaint } from './edges.js';
import type { GraphLayout, PlacedEdge, PlacedEdgeLabel } from './graph.js';
import { expanded, overlaps, routeOrthogonal, segmentCrossesBox, simplifyRoute, type Rectangle } from './orthogonal-routing.js';
import { graphEdgeVisible, placeParallelShafts } from './parallel-arrows.js';

const gap = 10;

export function inlineLabelPadding(edge: DiagramEdge): number {
  return 4 + (edge.labelFrameStyle?.width ?? 0) / 2;
}

export function inlineShaftClearance(edge: PlacedEdge, renderer: RendererName): number {
  const style = edgeShaftPaint(edge.edge.style, renderer);
  const slots = placeParallelShafts(edge.edge, edge.points, renderer)?.filter(slot => !slot.style.hidden);
  const width = style?.width ?? (renderer === 'excalidraw' ? 2 : 1.8);
  const pen = slots?.length ? Math.max(...slots.map(slot => Math.abs(slot.offset) + slot.width / 2)) : width / 2;
  return pen + (edge.edge.labelFrameStyle?.width ?? 0) / 2 + 2;
}

function labelBounds(label: PlacedEdgeLabel, a: Point, b: Point, fraction: number): Rectangle {
  return { x: a.x + (b.x - a.x) * fraction - label.width / 2,
    y: a.y + (b.y - a.y) * fraction - label.height / 2, width: label.width, height: label.height };
}

function segmentBounds(a: Point, b: Point): Rectangle {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

function pointAlong(a: Point, b: Point, progress: number): Point {
  return { x: a.x + (b.x - a.x) * progress, y: a.y + (b.y - a.y) * progress };
}

function routeSegments(points: Point[]) {
  return points.slice(1).flatMap((b, index) => {
    const a = points[index]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return length > 1e-6 ? [{ a, b, index, length }] : [];
  });
}

/** Reserve the outside run between two points on an existing connector.
 * Retain the original terminal tangents and both ends of every comment or
 * AssociationClass reception. The caption has no identity in the model.
 * UML 2.5.1 §§7.8.2.5 and 11.5.4. https://www.omg.org/spec/UML/2.5.1/PDF */
function outerCaption(layout: GraphLayout, placed: PlacedEdge, label: PlacedEdgeLabel,
  obstacles: Rectangle[], contacts: Point[], clearance: number): Rectangle | undefined {
  const padding = clearance + gap + 12;
  for (const { a, b, index, length } of routeSegments(placed.points).sort((a, b) => b.length - a.length)) {
    const progress = contacts.flatMap(point => {
      const t = ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length ** 2;
      const onRoute = pointAlong(a, b, t);
      return t > 0 && t < 1 && Math.hypot(point.x - onRoute.x, point.y - onRoute.y) < 1e-5 ? [t] : [];
    }).sort((a, b) => a - b);
    const stops = [0, ...progress, 1];
    for (const [interval, end] of stops.slice(1).entries()) {
      const start = stops[interval]!;
      if (end - start < 1e-5) continue;
      for (const inset of [.24, .39]) {
        const first = pointAlong(a, b, start + (end - start) * inset);
        const last = pointAlong(a, b, end - (end - start) * inset);
        const center = pointAlong(first, last, .5);
        const side = { ...label, x: layout.width + padding, y: Math.max(padding, center.y - label.height / 2) };
        const below = { ...label, x: Math.max(padding, center.x - label.width / 2), y: layout.height + padding };
        for (const candidate of [side, below]) {
          const horizontal = candidate === below;
          const sign = horizontal ? Math.sign(last.x - first.x) : Math.sign(last.y - first.y);
          const axis = horizontal ? 'x' : 'y';
          const halfSpan = (horizontal ? candidate.width : candidate.height) / 2;
          const middle = { x: candidate.x + candidate.width / 2, y: candidate.y + candidate.height / 2 };
          const entry = { ...middle, [axis]: middle[axis] - (sign || 1) * (halfSpan + clearance + gap) };
          const exit = { ...middle, [axis]: middle[axis] + (sign || 1) * (halfSpan + clearance + gap) };
          const avoid = [...obstacles, expanded(candidate, clearance + 3)];
          const incoming = routeOrthogonal(first, entry, avoid);
          const outgoing = incoming && routeOrthogonal(exit, last, avoid);
          if (!outgoing || !incoming) continue;
          placed.points = simplifyRoute([...placed.points.slice(0, index + 1), ...incoming, ...outgoing,
            ...placed.points.slice(index + 1)]);
          for (const point of placed.points) {
            layout.width = Math.max(layout.width, Math.ceil(point.x + padding));
            layout.height = Math.max(layout.height, Math.ceil(point.y + padding));
          }
          return candidate;
        }
      }
    }
  }
}

/** PlantUML State, “Edge Label Style”, places a caption on the
 * shaft. Keep UML 2.5.1 §14.2.4.8 trigger/guard/effect text
 * separate from the layout-derived caption rectangle.
 * https://plantuml.com/state-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function placeInlineLabelNodes(layout: GraphLayout, renderer: RendererName): void {
  if (!layout.edges.some(({ edge }) => edge.labelPlacement === 'node')) return;
  const owners = new Map(layout.nodes.map(node => [node.node.id, node]));
  const occupied = layout.edges.flatMap(({ edge, labels }) =>
    labels.filter(label => edge.labelPlacement !== 'node' || label.position !== 'center'));
  const visible = layout.edges.filter(({ edge }) => graphEdgeVisible(edge));
  const clearances = new Map(visible.map(placed => [placed, inlineShaftClearance(placed, renderer)]));
  const leaders = [...layout.noteLinks ?? [], ...layout.associationClassLinks ?? []];
  const leaderBoxes = leaders.flatMap(({ points }) => routeSegments(points).map(({ a, b }) => expanded(segmentBounds(a, b), 3)));
  const attachments = layout.nodes.flatMap(node => {
    const portInk = node.ports.flatMap(port => port.caption ? [port, port.caption] : [port]);
    const pointer = node.notePointer;
    return pointer ? [...portInk, ...pointer.base.map(base => expanded(segmentBounds(base, pointer.tip), 2))] : portInk;
  });
  for (const [index, placed] of layout.edges.entries()) {
    if (placed.edge.labelPlacement !== 'node' || !clearances.has(placed) || placed.edge.interfaces || placed.edge.kind === 'assembly') continue;
    const label = placed.labels.find(row => row.position === 'center');
    if (!label) continue;
    const ancestors = new Set<string>();
    for (const endpoint of [placed.edge.from, placed.edge.to]) {
      for (let parent = owners.get(endpoint.split('.', 1)[0]!)?.node.parent; parent && !ancestors.has(parent);
        parent = owners.get(parent)?.node.parent) ancestors.add(parent);
    }
    const obstacles: Rectangle[] = [
      ...layout.nodes.map(node => ancestors.has(node.node.id) || node.regionArea ? { ...node, height: node.headerHeight } : node),
      ...layout.annotations ?? [],
      ...occupied, ...attachments, ...layout.qualifiers ?? [], ...layout.interfaceGlyphs?.map(glyph => glyph.bounds) ?? [],
    ];
    const contacts = [
      ...(layout.noteAnchors ?? []).filter(row => row.edgeIndex === index).map(row => row.point),
      ...leaders.filter(row => row.edgeIndex === index).flatMap(row => row.points.slice(0, 1)),
    ];
    const clearance = clearances.get(placed)!;
    const segments = routeSegments(placed.points).sort((a, b) => b.length - a.length);
    let box: Rectangle | undefined;
    for (const { a, b, length } of segments) {
      const span = (Math.abs(b.x - a.x) * label.width + Math.abs(b.y - a.y) * label.height) / length;
      const inset = (span / 2 + gap + clearance) / length;
      if (inset > .5) continue;
      const candidates = [.5, inset, 1 - inset].map(fraction => labelBounds(label, a, b, fraction));
      box = candidates.find(bounds =>
        bounds.x >= 0 && bounds.y >= 0 &&
        ![...obstacles, ...leaderBoxes].some(box => overlaps(expanded(bounds, 3), box)) &&
        !contacts.some(point => overlaps(expanded(bounds, clearance + 2), { ...point, width: 1, height: 1 })) &&
        !visible.some(other => other !== placed && routeSegments(other.points).some(({ a, b }) =>
          segmentCrossesBox(a, b, expanded(bounds, clearances.get(other)!)))));
      if (box) break;
    }
    box ??= outerCaption(layout, placed, label, obstacles, contacts, clearance);
    if (box) {
      Object.assign(label, box, { inlineNode: true });
      layout.width = Math.max(layout.width, Math.ceil(label.x + label.width + 12 + clearance));
      layout.height = Math.max(layout.height, Math.ceil(label.y + label.height + 12 + clearance));
    }
    occupied.push(label);
  }
}

function clippedRange(a: Point, b: Point, bounds: Rectangle): [number, number] | undefined {
  let enter = 0, exit = 1;
  for (const [axis, extent] of [['x', 'width'], ['y', 'height']] as const) {
    const delta = b[axis] - a[axis];
    if (delta === 0) {
      if (a[axis] < bounds[axis] || a[axis] > bounds[axis] + bounds[extent]) return;
      continue;
    }
    const first = (bounds[axis] - a[axis]) / delta;
    const last = (bounds[axis] + bounds[extent] - a[axis]) / delta;
    enter = Math.max(enter, Math.min(first, last));
    exit = Math.min(exit, Math.max(first, last));
    if (enter >= exit) return;
  }
  return [enter, exit];
}

/** Ink breaks at the rectangle. Return the authored tip objects at
 * each visible end so the caller can retain their head and marker. */
export function inlineLabelShafts(points: Point[], label: Rectangle, clearance: number): Point[][] {
  const bounds = expanded(label, clearance);
  const pieces: Point[][] = [];
  let current = [points[0]!];
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]!, b = points[index]!;
    const clipped = clippedRange(a, b, bounds);
    if (!clipped) {
      if (!current.length) current.push(a);
      current.push(b);
      continue;
    }
    const pointAt = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const [enter, exit] = clipped;
    if (enter > 0) current.push(pointAt(enter));
    if (current.length > 1) pieces.push(current);
    current = exit < 1 ? [pointAt(exit), b] : [];
  }
  if (current.length > 1) pieces.push(current);
  return pieces;
}
