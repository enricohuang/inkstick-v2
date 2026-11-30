import type { Point } from './canvas.js';
import type { GraphLayout } from './graph.js';
import type { Rectangle } from './orthogonal-routing.js';

type Axis = 'x' | 'y';
interface Band { start: number; end: number; coveredBefore: number }

/** Stretch free intervals between measured ink. Coordinates inside any
 * occupied band receive a constant translation, so captions, terminals
 * and shapes share their measured dimensions. A route's bends and ends
 * use the same coordinate map and retain their orthogonal runs.
 * Graphviz ratio documents the numeric convention used by its frontend.
 * https://graphviz.org/docs/attrs/ratio/ */
function axisExpansion(axis: Axis, length: number, extra: number, boxes: readonly Rectangle[]) {
  if (extra <= 0) return (value: number) => value;
  const extent = axis === 'x' ? 'width' : 'height';
  const intervals = boxes.map(box => ({
    start: Math.max(0, box[axis]), end: Math.min(length, box[axis] + box[extent]),
  })).filter(interval => interval.start < interval.end).sort((a, b) => a.start - b.start);
  const occupied: Band[] = [];
  for (const interval of intervals) {
    const previous = occupied.at(-1);
    if (previous && interval.start <= previous.end) previous.end = Math.max(previous.end, interval.end);
    else occupied.push({ ...interval, coveredBefore: previous ? previous.coveredBefore + previous.end - previous.start : 0 });
  }
  const last = occupied.at(-1);
  const free = length - (last ? last.coveredBefore + last.end - last.start : 0);
  if (free <= 0) return (value: number) => value + extra / 2;
  return (value: number) => {
    const position = Math.max(0, Math.min(length, value));
    let low = 0, high = occupied.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (occupied[middle]!.start <= position) low = middle + 1;
      else high = middle;
    }
    const band = occupied[low - 1];
    const covered = band ? band.coveredBefore + Math.min(position, band.end) - band.start : 0;
    return value + (position - covered) / free * extra;
  };
}

export function expandGraphAspect(layout: GraphLayout, ratio: number | undefined): boolean {
  if (ratio === undefined || layout.width <= 0 || layout.height <= 0) return false;
  const frame = (node: GraphLayout['nodes'][number]) => node.hasChildren || node.regionArea || node.lane !== undefined;
  if (layout.nodes.filter(node => !frame(node)).length < 2) return false;
  const width = Math.max(layout.width, layout.height * ratio);
  const height = Math.max(layout.height, layout.width / ratio);
  if (!Number.isFinite(width) || !Number.isFinite(height))
    throw new RangeError('Aspect ratio exceeds representable layout dimensions. Use a less extreme ratio.');
  if (width === layout.width && height === layout.height) return false;
  const ink = [
    ...layout.nodes.flatMap(node => frame(node) ? [] : [node]),
    ...layout.nodes.flatMap(node => node.ports.flatMap(port => [port, ...(port.caption ? [port.caption] : [])])),
    ...layout.edges.flatMap(edge => edge.labels),
    ...(layout.annotations ?? []),
    ...(layout.qualifiers ?? []),
  ];
  const frames = layout.nodes.filter(frame);
  const across = axisExpansion('x', layout.width, width - layout.width, [
    ...ink, ...frames.flatMap(node => node.lane && !node.lane.columns ? [{ ...node, width: node.lane.headerSize }] : []),
  ]);
  const down = axisExpansion('y', layout.height, height - layout.height, [
    ...ink, ...frames.map(node => ({ ...node, height: node.lane?.columns ? node.lane.headerSize : node.headerHeight })),
  ]);
  mapGraphInk(layout, across, down, frame);
  layout.width = width;
  layout.height = height;
  return true;
}

/** Shift the full measured view when a top or left annotation adds a margin. */
export function shiftGraphOrigin(layout: GraphLayout, dx: number, dy: number): void {
  if (dx === 0 && dy === 0) return;
  mapGraphInk(layout, x => x + dx, y => y + dy, () => false);
  layout.width += dx;
  layout.height += dy;
}

function mapGraphInk(
  layout: GraphLayout, across: (x: number) => number, down: (y: number) => number,
  stretch: (node: GraphLayout['nodes'][number]) => boolean,
): void {
  const translated = new WeakSet<Point>();
  const move = (point: Point) => {
    if (translated.has(point)) return;
    translated.add(point);
    point.x = across(point.x);
    point.y = down(point.y);
  };
  for (const node of layout.nodes) {
    const resize = stretch(node);
    const right = resize ? across(node.x + node.width) : undefined;
    const bottom = resize ? down(node.y + node.height) : undefined;
    move(node);
    if (right !== undefined) node.width = right - node.x;
    if (bottom !== undefined) node.height = bottom - node.y;
    for (const port of node.ports) {
      move(port);
      if (port.caption) move(port.caption);
    }
  }
  for (const edge of layout.edges) {
    edge.points.forEach(move);
    edge.labels.forEach(move);
  }
  for (const item of [...(layout.associationClassLinks ?? []), ...(layout.noteLinks ?? []), ...(layout.separators ?? [])])
    item.points.forEach(move);
  for (const { point } of layout.noteAnchors ?? []) move(point);
  for (const qualifier of layout.qualifiers ?? []) move(qualifier);
  for (const annotation of layout.annotations ?? []) move(annotation);
}
