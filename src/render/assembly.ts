import type { PageBorder } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { drawSocket } from './interface-symbol.js';

interface Bounds { x: number; y: number; width: number; height: number }
interface StraightRun { origin: Point; direction: Point; start: number; length: number }

interface AssemblyGeometry {
  edgeIndex: number;
  center: Point;
  direction: Point;
  radius: number;
  start: number;
  end: number;
  bounds: Bounds;
}

export interface AssemblyGlyph extends AssemblyGeometry {
  position: 'middle';
  kind: 'assembly-right';
}

const radius = 12;
const ballRadius = 8;
const clearance = 18;
const endpointKinds = new Set(['class', 'component', 'part']);
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const along = (point: Point, direction: Point, span: number) => ({ x: point.x + direction.x * span, y: point.y + direction.y * span });

export function straightRuns(points: readonly Point[]): StraightRun[] {
  const runs: StraightRun[] = [];
  let start = 0;
  for (const [index, point] of points.slice(1).entries()) {
    const origin = points[index]!;
    const length = distance(origin, point);
    if (length < 0.001) continue;
    const direction = { x: (point.x - origin.x) / length, y: (point.y - origin.y) / length };
    const previous = runs.at(-1);
    // Layout may retain collinear bends where one route crosses a frame.
    // A glyph can use that uninterrupted run at its full nominal size.
    if (previous && distance(previous.direction, direction) < 0.001) previous.length += length;
    else runs.push({ origin, direction, start, length });
    start += length;
  }
  return runs;
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.x < b.x + b.width + 4 && a.x + a.width + 4 > b.x &&
    a.y < b.y + b.height + 4 && a.y + a.height + 4 > b.y;
}

/** UML 2.5.1 §§10.4.4 and 11.2.4. The compact assembly integrates the
 * provider's ball and the consumer's socket into one connector route. */
export function placeAssemblyGlyphs(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): AssemblyGlyph[] {
  if (!edges.some(({ edge }) => edge.kind === 'assembly')) return [];
  const byId = new Map(nodes.map(node => [node.node.id, node]));
  const obstacles: Bounds[] = edges.flatMap(edge => edge.labels);
  for (const node of nodes) {
    obstacles.push(node.hasChildren ? { ...node, height: node.headerHeight } : node);
    for (const port of node.ports) {
      obstacles.push(port);
      if (port.caption) obstacles.push(port.caption);
    }
  }
  const glyphs: AssemblyGlyph[] = [];
  for (const [edgeIndex, { edge, points }] of edges.entries()) {
    if (edge.kind !== 'assembly' || edge.interfaces) continue;
    const owners = [edge.from, edge.to].map(endpoint => byId.get(endpoint.split('.')[0]!));
    // Named interface nodes already own their ball or socket. Only an
    // assembly between parts/classifiers receives an inline symbol.
    if (!owners.every(owner => owner && endpointKinds.has(owner.node.kind))) continue;
    const glyph = findAssemblyPosition(points, obstacles, edgeIndex);
    if (!glyph) throw new Error(`Interface symbol has no clear straight route: ${edge.from} → ${edge.to} (middle).`);
    obstacles.push(glyph.bounds);
    glyphs.push(glyph);
  }
  return glyphs;
}

function findAssemblyPosition(points: readonly Point[], obstacles: readonly Bounds[], edgeIndex: number): AssemblyGlyph | undefined {
  const runs = straightRuns(points).sort((a, b) => b.length - a.length);
  for (const run of runs) {
    if (run.length < 2 * clearance) continue;
    const midpoint = run.length / 2;
    const offsets = [midpoint, clearance, run.length - clearance];
    for (let step = 16; midpoint - step > clearance; step += 16) offsets.push(midpoint - step, midpoint + step);
    for (const offset of offsets) {
      const center = along(run.origin, run.direction, offset);
      const bounds = { x: center.x - radius - 2, y: center.y - radius - 2, width: radius * 2 + 4, height: radius * 2 + 4 };
      if (bounds.x < 12 || bounds.y < 12 || obstacles.some(obstacle => overlaps(bounds, obstacle))) continue;
      const position = run.start + offset;
      return {
        edgeIndex, position: 'middle', kind: 'assembly-right', center, direction: run.direction, radius,
        start: position - ballRadius, end: position + radius, bounds,
      };
    }
  }
}

export function sliceRoute(points: readonly Point[], from: number, to: number): Point[] {
  const slice: Point[] = [];
  let passed = 0;
  for (const [index, next] of points.slice(1).entries()) {
    const previous = points[index]!;
    const length = distance(previous, next);
    if (!length) continue;
    const start = Math.max(from, passed);
    const end = Math.min(to, passed + length);
    if (end > start) {
      const direction = { x: (next.x - previous.x) / length, y: (next.y - previous.y) / length };
      if (slice.length === 0) slice.push(along(previous, direction, start - passed));
      slice.push(along(previous, direction, end - passed));
    }
    passed += length;
    if (passed >= to) break;
  }
  return slice;
}

export function drawAssembly(
  canvas: DrawingSurface, points: readonly Point[], glyph: AssemblyGeometry, key: string, dashed: boolean, pen?: PageBorder,
): void {
  drawAssemblyStems(canvas, points, glyph, key, dashed, pen);
  drawAssemblySymbol(canvas, glyph, key, pen);
}

export function drawAssemblyStems(
  canvas: DrawingSurface, points: readonly Point[], glyph: AssemblyGeometry, key: string, dashed: boolean, pen?: PageBorder,
): void {
  // The provider's stem stops at the ball while the consumer's stem meets
  // the back of the socket. Leave the intervening gap clear of shaft ink.
  canvas.line(sliceRoute(points, 0, glyph.start), `${key}:provider`, dashed, pen);
  canvas.line(sliceRoute(points, glyph.end, Infinity), `${key}:consumer`, dashed, pen);
}

export function drawAssemblySymbol(canvas: DrawingSurface, glyph: AssemblyGeometry, key: string, pen?: PageBorder): void {
  const opening = { x: -glyph.direction.x, y: -glyph.direction.y };
  canvas.group(`data-interface-edge="${glyph.edgeIndex}" data-interface-position="middle" data-interface-kind="assembly-right"`, () => {
    canvas.ellipse(glyph.center, ballRadius * 2, ballRadius * 2, `${key}:ball`);
    drawSocket(canvas, glyph.center, opening, glyph.radius, `${key}:socket`);
  });
}
