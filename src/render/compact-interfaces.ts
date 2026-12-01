import type { InterfaceFill, InterfaceSymbols, PageBorder } from '../model.js';
import { sliceRoute, straightRuns } from './assembly.js';
import { defaultPageBackground, type DrawingSurface, type Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { drawSocket } from './interface-symbol.js';
import { escapeXml } from './text.js';

type Position = 'source' | 'middle' | 'target';
type Kind = NonNullable<InterfaceSymbols[Position]>;
type Bounds = Point & { width: number; height: number };
type Run = ReturnType<typeof straightRuns>[number];

export interface CompactInterfaceGlyph {
  edgeIndex: number;
  position: Position;
  kind: Kind;
  center: Point;
  direction: Point;
  radius: number;
  start: number;
  end: number;
  bounds: Bounds;
}

const ball = 8;
const socket = 12;
const wallClearance = 6;
export const compactInterfaceRankGap = 144;

function socketSide(position: Position, kind: Kind): 'left' | 'right' | 'both' | undefined {
  if (kind === 'assembly-both') return 'both';
  if (kind === 'assembly-left' || kind === 'assembly' && position === 'target') return 'left';
  if (kind === 'assembly-right' || kind === 'assembly') return 'right';
}

function shapeMeasure(position: Position, kind: Kind) {
  const side = socketSide(position, kind);
  const left = kind === 'required' || side === 'left' || side === 'both' ? socket : ball;
  const right = kind === 'required' || side === 'right' || side === 'both' ? socket : ball;
  return { left, right, radius: Math.max(left, right) };
}

function atPosition(run: Run, distance: number, edgeIndex: number, position: Position, kind: Kind): CompactInterfaceGlyph {
  const { left, right, radius } = shapeMeasure(position, kind);
  const at = distance - run.start;
  const center = { x: run.origin.x + at * run.direction.x, y: run.origin.y + at * run.direction.y };
  const border = radius + 2;
  return {
    edgeIndex, position, kind, center, direction: run.direction, radius,
    start: distance - left, end: distance + right,
    bounds: { x: center.x - border, y: center.y - border, width: border * 2, height: border * 2 },
  };
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.x < b.x + b.width + 4 && a.x + a.width + 4 > b.x &&
    a.y < b.y + b.height + 4 && a.y + a.height + 4 > b.y;
}

/** UML 2.5.1 §§10.4.4 and 11.2.4 show provided and required interface
 * symbols. These glyphs belong to the connector's view. The positions
 * and cuts are distances on its routed centerline, with room at the wall
 * and at the first bend for each terminal.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function placeCompactInterfaceGlyphs(
  nodes: readonly PlacedNode[], edges: readonly PlacedEdge[], additionalObstacles: readonly Bounds[] = [],
): CompactInterfaceGlyph[] {
  if (!edges.some(({ edge }) => edge.interfaces)) return [];
  const obstacles: Bounds[] = [...additionalObstacles, ...edges.flatMap(edge => edge.labels)];
  for (const node of nodes) {
    obstacles.push(node.hasChildren ? { ...node, height: node.headerHeight } : node, ...node.ports);
    for (const port of node.ports) if (port.caption) obstacles.push(port.caption);
  }
  const result: CompactInterfaceGlyph[] = [];
  for (const [edgeIndex, { edge, points }] of edges.entries()) {
    if (!edge.interfaces) continue;
    const runs = straightRuns(points);
    const first = runs[0], last = runs.at(-1);
    if (!first || !last) continue;
    const length = last.start + last.length;
    const { source, middle, target } = edge.interfaces;
    const terminal = (position: 'source' | 'target', kind: Kind, after = 0) => {
      const { radius } = shapeMeasure(position, kind);
      const inset = radius + wallClearance;
      const endRuns = position === 'source' ? runs : [...runs].reverse();
      for (const run of endRuns) {
        if (run.length < inset + radius) continue;
        const distance = position === 'source' ? run.start + inset : run.start + run.length - inset;
        const glyph = atPosition(run, distance, edgeIndex, position, kind);
        if (glyph.start >= after) return glyph;
      }
      throw new Error(`Interface symbol has no clear straight route: ${edge.from} → ${edge.to} (${position}).`);
    };
    const from = source && terminal('source', source);
    const to = target && terminal('target', target, from ? from.end + wallClearance : 0);
    if (from) result.push(from);
    if (middle) {
      const { left, right } = shapeMeasure('middle', middle);
      const slots = runs.flatMap(run => {
        const start = Math.max(run.start, from?.end ?? 0) + left + wallClearance;
        const end = Math.min(run.start + run.length, to?.start ?? length) - right - wallClearance;
        if (end < start) return [];
        const center = Math.max(start, Math.min(end, length / 2));
        return [center, start, end].map(at => atPosition(run, at, edgeIndex, 'middle', middle));
      }).sort((a, b) => Math.abs((a.start + a.end - length) / 2) - Math.abs((b.start + b.end - length) / 2));
      const glyph = slots.find(slot => !obstacles.some(obstacle => overlaps(slot.bounds, obstacle)));
      if (!glyph) throw new Error(`Interface symbol has no clear straight route: ${edge.from} → ${edge.to} (middle).`);
      obstacles.push(glyph.bounds);
      result.push(glyph);
    }
    if (to) result.push(to);
    if (from) obstacles.push(from.bounds);
    if (to) obstacles.push(to.bounds);
  }
  return result;
}

export function compactInterfaceRoute(points: readonly Point[], glyphs: readonly CompactInterfaceGlyph[]): Point[][] {
  const ordered = [...glyphs].sort((a, b) => a.start - b.start);
  let start = 0;
  const parts = ordered.map(glyph => {
    const part = sliceRoute(points, start, glyph.start);
    start = Math.max(start, glyph.end);
    return part;
  });
  parts.push(sliceRoute(points, start, Infinity));
  return parts;
}

export function drawCompactInterface(
  canvas: DrawingSurface, glyph: CompactInterfaceGlyph, edgeId: string, key: string,
  fill?: InterfaceFill, stroke?: Pick<PageBorder, 'color' | 'roughness'>,
): void {
  const { position, kind, center, direction } = glyph;
  const opposite = { x: -direction.x, y: -direction.y };
  const side = socketSide(position, kind);
  canvas.group(`data-interface-edge="${escapeXml(edgeId)}" data-interface-position="${position}" data-interface-kind="${kind}"`, () => {
    // The ball has its own fill. Socket and ball outlines use the ordinary
    // connector color at the backend pen width, independent of shaft dash,
    // gradient, width and outer arrowhead suppression.
    if (kind !== 'required') canvas.ellipse(center, ball * 2, ball * 2, key + ':ball', false, {
      fill: fill?.background ?? defaultPageBackground, fillStyle: fill?.fill, stroke: stroke?.color, roughness: stroke?.roughness,
    });
    if (kind === 'required') drawSocket(canvas, center, position === 'source' ? direction : opposite, socket, key + ':socket', stroke);
    if (side === 'left' || side === 'both') drawSocket(canvas, center, direction, socket, key + ':left', stroke);
    if (side === 'right' || side === 'both') drawSocket(canvas, center, opposite, socket, key + ':right', stroke);
  });
}
