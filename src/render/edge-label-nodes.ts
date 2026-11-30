import type { Point } from './canvas.js';
import type { GraphLayout, PlacedEdgeLabel } from './graph.js';
import { expanded, overlaps, type Rectangle } from './orthogonal-routing.js';

const gap = 10;

function labelBounds(label: PlacedEdgeLabel, a: Point, b: Point, fraction: number): Rectangle {
  return { x: a.x + (b.x - a.x) * fraction - label.width / 2,
    y: a.y + (b.y - a.y) * fraction - label.height / 2, width: label.width, height: label.height };
}

/** PlantUML State, “Edge Label Style”, places a caption on the
 * shaft. Keep UML 2.5.1 §14.2.4.8 trigger/guard/effect text
 * separate from the layout-derived caption rectangle.
 * https://plantuml.com/state-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function placeInlineLabelNodes(layout: GraphLayout): void {
  if (!layout.edges.some(({ edge }) => edge.labelPlacement === 'node')) return;
  const owners = new Map(layout.nodes.map(node => [node.node.id, node]));
  const occupied = layout.edges.flatMap(({ edge, labels }) => edge.labelPlacement !== 'node' ? labels : []);
  for (const [index, placed] of layout.edges.entries()) {
    if (placed.edge.labelPlacement !== 'node' || placed.edge.interfaces) continue;
    const label = placed.labels.find(row => row.position === 'center');
    if (!label) continue;
    const ancestors = new Set<string>();
    for (const endpoint of [placed.edge.from, placed.edge.to]) {
      for (let parent = owners.get(endpoint.split('.', 1)[0]!)?.node.parent; parent && !ancestors.has(parent);
        parent = owners.get(parent)?.node.parent) ancestors.add(parent);
    }
    const obstacles: Rectangle[] = [
      ...layout.nodes.map(node => ancestors.has(node.node.id) || node.regionArea ? { ...node, height: node.headerHeight } : node),
      ...occupied,
    ];
    const contacts = [
      ...(layout.noteAnchors ?? []).filter(row => row.edgeIndex === index).map(row => row.point),
      ...(layout.associationClassLinks ?? []).filter(row => row.edgeIndex === index).map(row => row.points[0]!),
    ];
    const segments = placed.points.slice(1).map((b, i) => {
      const a = placed.points[i]!;
      return { a, b, length: Math.hypot(b.x - a.x, b.y - a.y) };
    }).sort((a, b) => b.length - a.length);
    for (const { a, b, length } of segments) {
      if (a.x !== b.x && a.y !== b.y) continue;
      const span = a.y === b.y ? label.width : label.height;
      if (length < span + 2 * gap) continue;
      const inset = (span / 2 + gap) / length;
      const candidates = [.5, inset, 1 - inset].map(fraction => labelBounds(label, a, b, fraction));
      const chosen = candidates.find(bounds =>
        bounds.x >= 0 && bounds.y >= 0 &&
        !obstacles.some(box => overlaps(expanded(bounds, 3), box)) &&
        !contacts.some(point => overlaps(expanded(bounds, 5), { ...point, width: 1, height: 1 })));
      if (!chosen) continue;
      Object.assign(label, chosen, { inlineNode: true });
      layout.width = Math.max(layout.width, Math.ceil(label.x + label.width + 12));
      layout.height = Math.max(layout.height, Math.ceil(label.y + label.height + 12));
      break;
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
export function inlineLabelShafts(points: Point[], bounds: Rectangle): Point[][] {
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
