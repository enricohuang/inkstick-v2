import type { ArrowShaft, DiagramEdge } from '../model.js';
import { mergeStyles } from '../style-merge.js';
import type { RendererName } from './backend.js';
import type { Point } from './canvas.js';
import { edgeShaftPaint } from './edges.js';

export interface ShaftPlacement {
  index: number;
  offset: number;
  width: number;
  points: Point[];
  style: ArrowShaft;
}

export function graphEdgeVisible(edge: DiagramEdge): boolean {
  const style = edge.style;
  return style?.hidden !== true && !style?.parallel?.shafts.every(shaft => shaft.hidden === true);
}

const scale = (point: Point, factor: number): Point => ({ x: point.x * factor, y: point.y * factor });
const sum = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
const normal = (a: Point, b: Point): Point => scale({ x: a.y - b.y, y: b.x - a.x }, 1 / Math.hypot(b.x - a.x, b.y - a.y));

/** Keep the shift perpendicular on each segment. A bounded miter joins
 * neighboring offsets. An acute turn or reversal bevels instead of
 * producing a long spike. See SVG 2 §13.5.5 for the join geometry.
 * https://www.w3.org/TR/SVG2/painting.html#LineJoin */
function offsetRoute(points: readonly Point[], offset: number): Point[] {
  const unique = points.filter((point, index) =>
    index === 0 || point.x !== points[index - 1]!.x || point.y !== points[index - 1]!.y);
  if (unique.length < 2 || Math.abs(offset) < 1e-9) return unique;
  const normals = unique.slice(1).map((point, index) => normal(unique[index]!, point));
  return unique.flatMap((point, index) => {
    const previous = normals[index - 1];
    const next = normals[index];
    if (!previous || !next) return [sum(point, scale((next ?? previous)!, offset))];
    const bisector = sum(previous, next);
    const denominator = 1 + dot(previous, next);
    if (denominator < 1e-9 || Math.hypot(bisector.x, bisector.y) > 4 * denominator)
      return [sum(point, scale(previous, offset)), sum(point, scale(next, offset))];
    return [sum(point, scale(bisector, offset / denominator))];
  });
}

/** The gap is clear space between neighboring pens. Every authored
 * shaft gets its slot, including hidden shafts. Resolved defaults
 * come from the selected drawing backend and the single-edge style. */
export function placeParallelShafts(edge: DiagramEdge, points: readonly Point[], renderer: RendererName): ShaftPlacement[] | undefined {
  if (!edge.style?.parallel) return;
  const { parallel, text: _captionStyle, ...base } = edge.style;
  const slots = parallel.shafts.map(shaft => {
    const style: ArrowShaft = edgeShaftPaint(mergeStyles([base, shaft]), renderer) ?? {};
    if (shaft.headColor !== undefined && shaft.headGradient === undefined) style.headGradient = null;
    const width = style.width ?? (renderer === 'excalidraw' ? 2 : 1.6);
    return { style, width };
  });
  const gap = parallel.gap ?? 2;
  const total = slots.reduce((width, slot) => width + slot.width, gap * (slots.length - 1));
  let cursor = -total / 2;
  return slots.map(({ style, width }, index) => {
    const offset = cursor + width / 2;
    cursor += width + gap;
    return { index, offset, width, style, points: offsetRoute(points, offset) };
  });
}
