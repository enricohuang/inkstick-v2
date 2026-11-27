import type { Point } from './canvas.js';

// Insert the jog within the first run to preserve both the middle of the
// route and the marker's original axis, even for an edge with just two points.
export function moveOrthogonalEnd(points: Point[], end: 'from' | 'to', tip: Point): void {
  const route = end === 'from' ? [...points] : [...points].reverse();
  const [old, next] = route as [Point, Point, ...Point[]];
  if (old.x === tip.x && old.y === tip.y) return;
  const horizontal = Math.abs(old.y - next.y) < 0.01;
  const middle = (horizontal ? old.x + next.x : old.y + next.y) / 2;
  const first = horizontal ? { x: middle, y: tip.y } : { x: tip.x, y: middle };
  const second = horizontal ? { x: middle, y: next.y } : { x: next.x, y: middle };
  const sameAxis = horizontal ? tip.y === next.y : tip.x === next.x;
  const elbows = sameAxis ? [] : [first, second];
  const revised = [tip, ...elbows, ...route.slice(1)];
  points.splice(0, points.length, ...(end === 'from' ? revised : revised.reverse()));
}
