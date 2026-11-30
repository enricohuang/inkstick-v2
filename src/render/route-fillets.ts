import type { Point } from './canvas.js';
import { overlaps, segmentCrossesBox, type Rectangle } from './orthogonal-routing.js';

const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function walk(from: Point, toward: Point, reach: number): Point {
  const fraction = reach / length(from, toward);
  return { x: from.x + (toward.x - from.x) * fraction, y: from.y + (toward.y - from.y) * fraction };
}

function triangleTouchesBox(a: Point, b: Point, c: Point, box: Rectangle): boolean {
  const left = Math.min(a.x, b.x, c.x), top = Math.min(a.y, b.y, c.y);
  const bounds = { x: left, y: top, width: Math.max(a.x, b.x, c.x) - left, height: Math.max(a.y, b.y, c.y) - top };
  if (!overlaps(bounds, box)) return false;
  if (segmentCrossesBox(a, b, box) || segmentCrossesBox(b, c, box) || segmentCrossesBox(c, a, box)) return true;
  const orientation = Math.sign(cross(a, b, c));
  for (const x of [box.x, box.x + box.width]) for (const y of [box.y, box.y + box.height]) {
    const p = { x, y };
    if ([cross(a, b, p), cross(b, c, p), cross(c, a, p)].every(side => side * orientation >= 0)) return true;
  }
  return false;
}

/** A quadratic Bézier lies inside the triangle spanned by its endpoints
 * and control point. Check the whole triangle and retain contact vertices.
 * https://www.w3.org/TR/SVG2/paths.html#PathDataQuadraticBezierCommands */
export function clearFilletRadii(points: readonly Point[], obstacles: readonly Rectangle[], contacts: readonly Point[]): number[] {
  return points.map((corner, index) => {
    const a = points[index - 1], b = points[index + 1];
    if (!a || !b || Math.abs(cross(a, corner, b)) < 1e-7 || contacts.some(p => length(p, corner) < 1e-7)) return 0;
    let reach = Math.min(22, length(a, corner) / 3, length(corner, b) / 3);
    while (reach >= 0.5) {
      const start = walk(corner, a, reach), end = walk(corner, b, reach);
      if (!obstacles.some(box => triangleTouchesBox(start, corner, end, box))) return reach;
      reach /= 2;
    }
    return 0;
  });
}

/** Marker trimming shortens the existing runs. Cap each fillet to the
 * remaining lengths so it stays inside its original clearance triangle. */
export function filletPath(points: readonly Point[], radii: readonly number[]): string | undefined {
  if (points.length < 3 || radii.every(value => value === 0)) return;
  const commands = [`M ${points[0]!.x} ${points[0]!.y}`];
  let curved = false;
  for (let index = 1; index < points.length - 1; index++) {
    const corner = points[index]!, a = points[index - 1]!, b = points[index + 1]!;
    const reach = Math.min(radii[index] ?? 0, length(a, corner) / 3, length(corner, b) / 3);
    if (reach > 1e-7) {
      const start = walk(corner, a, reach), end = walk(corner, b, reach);
      commands.push(`L ${start.x} ${start.y}`, `Q ${corner.x} ${corner.y} ${end.x} ${end.y}`);
      curved = true;
    } else commands.push(`L ${corner.x} ${corner.y}`);
  }
  const last = points.at(-1)!;
  commands.push(`L ${last.x} ${last.y}`);
  return curved ? commands.join(' ') : undefined;
}
