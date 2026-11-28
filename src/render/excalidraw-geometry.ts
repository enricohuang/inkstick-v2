import type { Segment } from './svg-path.js';
import type { Box, Point } from './svg-scene.js';

export const samePoint = (a: Point, b: Point): boolean => a[0] === b[0] && a[1] === b[1];

export function scenePointBounds(points: readonly Point[]): Box {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const [x, y] of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function sceneClipState(bounds: Box, clip: Box, pad = 0): 'inside' | 'outside' | 'partial' {
  const x = bounds.x - pad, y = bounds.y - pad;
  const right = bounds.x + bounds.width + pad, bottom = bounds.y + bounds.height + pad;
  const clipRight = clip.x + clip.width, clipBottom = clip.y + clip.height;
  if (right < clip.x || bottom < clip.y || x > clipRight || y > clipBottom || !clip.width || !clip.height) return 'outside';
  return x >= clip.x && y >= clip.y && right <= clipRight && bottom <= clipBottom ? 'inside' : 'partial';
}

export interface SceneSubpath { points: Point[]; closed: boolean }

const midpoint = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function chordDistance(point: Point, start: Point, end: Point): number {
  const dx = end[0] - start[0], dy = end[1] - start[1], denominator = dx * dx + dy * dy;
  const projection = denominator === 0 ? 0 :
    Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / denominator));
  return Math.hypot(point[0] - start[0] - projection * dx, point[1] - start[1] - projection * dy);
}

/** Excalidraw linear elements hold point arrays. Flatten the existing
 * seeded strokes to one tenth of a physical SVG pixel before export.
 * SVG 2 §9.3.6 describes the cubic curve whose ink is subdivided here.
 * https://www.w3.org/TR/SVG2/paths.html#PathDataCubicBezierCommands */
export function flattenScenePath(path: readonly Segment[], count: (amount: number) => void): SceneSubpath[] {
  const result: SceneSubpath[] = [];
  let current: SceneSubpath | undefined;
  let last: Point = [0, 0];
  const add = (point: Point) => {
    count(1);
    current!.points.push(point);
    last = point;
  };
  const open = (point: Point) => {
    current = { points: [], closed: false };
    result.push(current);
    add(point);
  };
  function subdivide(a: Point, b: Point, c: Point, d: Point, depth = 0): void {
    if (Math.max(chordDistance(b, a, d), chordDistance(c, a, d)) <= 0.1) {
      add(d);
      return;
    }
    if (depth >= 20) throw new RangeError('Scene curve exceeds the subdivision budget. Reduce export sizing.');
    const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d);
    const abc = midpoint(ab, bc), bcd = midpoint(bc, cd), center = midpoint(abc, bcd);
    subdivide(a, ab, abc, center, depth + 1);
    subdivide(center, bcd, cd, d, depth + 1);
  }
  for (const segment of path) {
    if (segment.kind === 'move') open(segment.end);
    else if (segment.kind === 'line') {
      if (!current) open(last);
      add(segment.end);
    } else if (segment.kind === 'cubic') {
      if (!current) open(last);
      subdivide(last, segment.first, segment.second, segment.end);
    } else if (current) {
      current.closed = true;
      if (!samePoint(last, current.points[0]!)) add(current.points[0]!);
      current = undefined;
    }
  }
  return result.filter(subpath => subpath.points.length >= 2);
}
