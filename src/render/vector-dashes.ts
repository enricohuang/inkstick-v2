import type { Segment } from './svg-path.js';
import type { Point } from './svg-scene.js';

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const midpoint = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// SVG 2 §§13.5.6–13.5.7. Odd dash arrays repeat and every subpath starts
// from the same phase. Keep adjacent lit edges in one path to retain joins.
// https://www.w3.org/TR/SVG2/painting.html#StrokeDashing
export function dashVectorPath(path: Segment[], pattern: readonly number[], offset: number): Segment[] {
  if (!pattern.length || pattern.every(length => length === 0)) return path;
  if (pattern.some(length => !Number.isFinite(length) || length < 0) || !Number.isFinite(offset))
    throw new RangeError('Dash geometry needs finite nonnegative lengths and a finite offset.');
  const dash = pattern.length % 2 === 0 ? pattern : [...pattern, ...pattern];
  const period = dash.reduce((total, length) => total + length, 0);
  if (period < 1e-5) throw new RangeError('Dash period is too small for bounded vector expansion.');

  const result: Segment[] = [];
  let pieces = 0, index = 0, remainingDash = 0, continues = false;
  let current: Point = [0, 0], start = current;
  const count = () => {
    if (++pieces > 500_000) throw new RangeError('Dash expansion exceeds 500000 pieces. Export pages or increase dash lengths.');
  };
  const dot = (point: Point) => {
    count();
    result.push({ kind: 'move', end: point }, { kind: 'line', end: point });
  };
  const advance = (point: Point, emit = true) => {
    do {
      index = (index + 1) % dash.length;
      remainingDash = dash[index]!;
      if (!remainingDash && index % 2 === 0 && emit) dot(point);
    } while (!remainingDash);
    continues = false;
  };
  const reset = () => {
    index = 0;
    remainingDash = dash[0]!;
    let phase = ((offset % period) + period) % period;
    if (!remainingDash) {
      if (!phase) dot(current);
      index = dash.length - 1;
      advance(current, false);
    }
    while (phase >= remainingDash) {
      phase -= remainingDash;
      advance(current, phase === 0);
    }
    remainingDash -= phase;
    continues = false;
  };
  const line = (end: Point) => {
    let origin = current;
    let remaining = distance(origin, end);
    if (!remaining) return;
    const dx = (end[0] - origin[0]) / remaining, dy = (end[1] - origin[1]) / remaining;
    while (remaining > 1e-10) {
      count();
      const step = Math.min(remainingDash, remaining);
      const next: Point = remaining === step ? end : [origin[0] + dx * step, origin[1] + dy * step];
      if (index % 2 === 0) {
        if (!continues) result.push({ kind: 'move', end: origin });
        result.push({ kind: 'line', end: next });
        continues = true;
      }
      origin = next;
      remaining -= step;
      remainingDash -= step;
      if (remainingDash < 1e-10) advance(next);
    }
    current = end;
  };
  const curve = (a: Point, b: Point, c: Point, d: Point, depth = 0) => {
    const chord = distance(a, d), hull = distance(a, b) + distance(b, c) + distance(c, d);
    const deviation = (p: Point) => chord ? Math.abs((d[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (d[1] - a[1])) / chord : distance(a, p);
    // De Casteljau subdivision limits the chord error and dash-length error
    // in physical pixels. The unchanged native path still carries the fill.
    if (depth >= 18 || (hull - chord <= 0.02 && Math.max(deviation(b), deviation(c)) <= 0.02)) {
      line(d);
      return;
    }
    const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d);
    const abc = midpoint(ab, bc), bcd = midpoint(bc, cd), mid = midpoint(abc, bcd);
    curve(a, ab, abc, mid, depth + 1);
    curve(mid, bcd, cd, d, depth + 1);
  };

  for (const segment of path) {
    if (segment.kind === 'move') {
      current = start = segment.end;
      reset();
    } else if (segment.kind === 'line') line(segment.end);
    else if (segment.kind === 'close') line(start);
    else if (segment.kind === 'cubic') curve(current, segment.first, segment.second, segment.end);
  }
  return result;
}
