import type { Point } from './canvas.js';

export interface Rectangle { x: number; y: number; width: number; height: number; }

/** Fit an orthogonal endpoint to the first face approached by its route. */
export function polygonReception(vertices: readonly Point[], point: Point, next: Point, horizontal: boolean): Point {
  const axis = horizontal ? 'x' : 'y';
  const cross = horizontal ? 'y' : 'x';
  const intersections: number[] = [];
  for (const [i, a] of vertices.entries()) {
    const b = vertices[(i + 1) % vertices.length]!;
    const fixed = point[cross];
    if (fixed < Math.min(a[cross], b[cross]) || fixed > Math.max(a[cross], b[cross])) continue;
    const span = b[cross] - a[cross];
    if (Math.abs(span) < 0.001) intersections.push(a[axis], b[axis]);
    else intersections.push(a[axis] + (b[axis] - a[axis]) * (fixed - a[cross]) / span);
  }
  if (!intersections.length) return point;
  const reception = next[axis] < point[axis] ? Math.min(...intersections) : Math.max(...intersections);
  return { ...point, [axis]: reception };
}

/** Keep the orthogonal run’s transverse coordinate as it reaches an ellipse. */
export function ellipseReception({ x, y, width, height }: Rectangle, point: Point, horizontal: boolean): Point {
  const rx = width / 2, ry = height / 2;
  const cx = x + rx, cy = y + ry;
  const projection = (ratio: number) => Math.sqrt(Math.max(0, 1 - ratio ** 2));
  return horizontal
    ? { x: cx + (Math.sign(point.x - cx) || 1) * rx * projection((point.y - cy) / ry), y: point.y }
    : { x: point.x, y: cy + (Math.sign(point.y - cy) || 1) * ry * projection((point.x - cx) / rx) };
}

export const expanded = (r: Rectangle, padding: number): Rectangle => ({ x: r.x - padding, y: r.y - padding, width: r.width + 2 * padding, height: r.height + 2 * padding });
export const overlaps = (a: Rectangle, b: Rectangle) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inside = (p: Point, r: Rectangle) => p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height;
export function segmentClear(a: Point, b: Point, obstacles: Rectangle[]): boolean {
  if (a.x !== b.x && a.y !== b.y) return false;
  return !obstacles.some(r => a.x === b.x
    ? a.x > r.x && a.x < r.x + r.width && Math.max(a.y, b.y) > r.y && Math.min(a.y, b.y) < r.y + r.height
    : a.y === b.y && a.y > r.y && a.y < r.y + r.height && Math.max(a.x, b.x) > r.x && Math.min(a.x, b.x) < r.x + r.width);
}

/** Clip a general line segment against a rectangle's open interior.
 * A route may run along the clearance boundary. */
export function segmentCrossesBox(a: Point, b: Point, box: Rectangle): boolean {
  let enter = 0, leave = 1;
  for (const [axis, extent] of [['x', 'width'], ['y', 'height']] as const) {
    const low = box[axis], high = low + box[extent], delta = b[axis] - a[axis];
    if (delta === 0) {
      if (a[axis] <= low || a[axis] >= high) return false;
    } else {
      const t0 = (low - a[axis]) / delta, t1 = (high - a[axis]) / delta;
      enter = Math.max(enter, Math.min(t0, t1));
      leave = Math.min(leave, Math.max(t0, t1));
      if (enter >= leave) return false;
    }
  }
  return enter < leave;
}
export function simplifyRoute(points: Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) {
    const a = result.at(-2), b = result.at(-1);
    if (b && point.x === b.x && point.y === b.y) continue;
    if (a && b && ((a.x === b.x && b.x === point.x && (b.y - a.y) * (point.y - b.y) >= 0) || (a.y === b.y && b.y === point.y && (b.x - a.x) * (point.x - b.x) >= 0))) result.pop();
    result.push(point);
  }
  return result;
}
interface Entry { x: number; y: number; axis: number; key: number; cost: number; score: number; }
/** A deterministic priority queue keeps routing independent of renderer style. */
class Queue {
  private entries: Entry[] = [];
  private before(a: Entry, b: Entry) { return a.score < b.score || (a.score === b.score && (a.cost < b.cost || (a.cost === b.cost && a.key < b.key))); }
  push(entry: Entry) {
    let index = this.entries.push(entry) - 1;
    while (index) { const parent = Math.floor((index - 1) / 2); if (!this.before(entry, this.entries[parent]!)) break; this.entries[index] = this.entries[parent]!; index = parent; }
    this.entries[index] = entry;
  }
  pop(): Entry | undefined {
    const result = this.entries[0], last = this.entries.pop();
    if (!this.entries.length || !last) return result;
    let index = 0;
    while (index * 2 + 1 < this.entries.length) {
      let child = index * 2 + 1;
      if (child + 1 < this.entries.length && this.before(this.entries[child + 1]!, this.entries[child]!)) child++;
      if (!this.before(this.entries[child]!, last)) break;
      this.entries[index] = this.entries[child]!; index = child;
    }
    this.entries[index] = last; return result;
  }
}
/** Route across the measured obstacle grid with a bend penalty and deterministic tie order. */
export function routeOrthogonal(start: Point, end: Point, obstacles: Rectangle[]): Point[] | undefined {
  if (obstacles.some(r => inside(start, r) || inside(end, r))) return undefined;
  if ((start.x === end.x || start.y === end.y) && segmentClear(start, end, obstacles)) return [start, end];
  for (const bend of [{ x: start.x, y: end.y }, { x: end.x, y: start.y }]) {
    if (segmentClear(start, bend, obstacles) && segmentClear(bend, end, obstacles)) return simplifyRoute([start, bend, end]);
  }
  const xs = [...new Set([start.x, end.x, ...obstacles.flatMap(r => [r.x, r.x + r.width])])].sort((a, b) => a - b);
  const ys = [...new Set([start.y, end.y, ...obstacles.flatMap(r => [r.y, r.y + r.height])])].sort((a, b) => a - b);
  const key = (x: number, y: number, axis: number) => (y * xs.length + x) * 3 + axis;
  const queue = new Queue(), distances = new Map<number, number>(), previous = new Map<number, Entry>();
  const first: Entry = { x: xs.indexOf(start.x), y: ys.indexOf(start.y), axis: 2, key: 0, cost: 0, score: 0 };
  first.key = key(first.x, first.y, 2); queue.push(first); distances.set(first.key, 0);
  let current: Entry | undefined;
  while ((current = queue.pop())) {
    if (current.cost !== distances.get(current.key)) continue;
    const a = { x: xs[current.x]!, y: ys[current.y]! };
    if (a.x === end.x && a.y === end.y) {
      const path = [a]; let cursor = current;
      while (previous.has(cursor.key)) { cursor = previous.get(cursor.key)!; path.push({ x: xs[cursor.x]!, y: ys[cursor.y]! }); }
      return simplifyRoute(path.reverse());
    }
    for (const [dx, dy, axis] of [[-1, 0, 0], [1, 0, 0], [0, -1, 1], [0, 1, 1]]) {
      const x = current.x + dx!, y = current.y + dy!;
      if (x < 0 || y < 0 || x >= xs.length || y >= ys.length) continue;
      const b = { x: xs[x]!, y: ys[y]! }; if (!segmentClear(a, b, obstacles)) continue;
      const cost = current.cost + Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + (current.axis !== 2 && current.axis !== axis ? 24 : 0);
      const id = key(x, y, axis!); if (cost >= (distances.get(id) ?? Infinity)) continue;
      distances.set(id, cost); previous.set(id, current);
      queue.push({ x, y, axis: axis!, key: id, cost, score: cost + Math.abs(b.x - end.x) + Math.abs(b.y - end.y) });
    }
  }
  return undefined;
}

/** Replace a provider's endpoint on a measured caption unit with a
 * contact on the visible body. Retain the rest of the provider route. */
export function rejoinNodeBody(points: readonly Point[], body: Rectangle, obstacles: readonly Rectangle[]): Point[] | undefined {
  const contains = (point: Point, box: Rectangle) => point.x >= box.x - 1e-6 && point.y >= box.y - 1e-6 &&
    point.x <= box.x + box.width + 1e-6 && point.y <= box.y + box.height + 1e-6;
  if (points.length < 2 || contains(points[0]!, body)) return;
  const clearance = obstacles.map(box => expanded(box, 4));
  const joinIndex = points.findIndex((point, index) => index > 0 && !clearance.some(box => contains(point, box)));
  if (joinIndex < 0) return;

  const join = points[joinIndex]!;
  const { x, y, width, height } = body;
  const center = { x: x + width / 2, y: y + height / 2 };
  const faces = [
    { axis: 'x' as const, coordinate: x, step: -1 },
    { axis: 'x' as const, coordinate: x + width, step: 1 },
    { axis: 'y' as const, coordinate: y, step: -1 },
    { axis: 'y' as const, coordinate: y + height, step: 1 },
  ].map(({ axis, coordinate, step }) => {
    const start = { ...center, [axis]: coordinate };
    return { start, approach: { ...start, [axis]: coordinate + step * 4 },
      distance: Math.hypot(join.x - start.x, join.y - start.y) };
  }).sort((a, b) => a.distance - b.distance);

  const blocked = [...clearance, expanded(body, 1)];
  for (const { start, approach } of faces) {
    const route = routeOrthogonal(approach, join, blocked);
    if (route) return simplifyRoute([start, ...route, ...points.slice(joinIndex + 1)]);
  }
}
