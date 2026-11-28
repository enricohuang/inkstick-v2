import { apply, finite, identity, svgLength, svgNumbers, svgTokens, type Box, type Matrix, type Point } from './svg-scene.js';
import type { Element } from '@xmldom/xmldom';

export type Segment = { kind: 'move' | 'line'; end: Point } |
  { kind: 'cubic'; first: Point; second: Point; end: Point } | { kind: 'close' };

export function transformPath(path: readonly Segment[], matrix: Matrix): Segment[] {
  return path.map(segment => {
    if (segment.kind === 'close') return segment;
    if (segment.kind === 'cubic') return { kind: 'cubic', first: apply(segment.first, matrix),
      second: apply(segment.second, matrix), end: apply(segment.end, matrix) };
    return { ...segment, end: apply(segment.end, matrix) };
  });
}

// SVG 2 §§B.2.4–B.2.5 converts endpoint arcs into ellipse-center parameters.
// https://www.w3.org/TR/SVG2/implnote.html#ArcConversionEndpointToCenter
// Quarter-arc cubics are shared with the other normalized Bézier segments.
function arcSegments(from: Point, to: Point, rx: number, ry: number, degrees: number, large: number, sweep: number): Segment[] {
  if ((large !== 0 && large !== 1) || (sweep !== 0 && sweep !== 1)) throw new Error('SVG arc flags must be zero or one.');
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (from[0] === to[0] && from[1] === to[1]) return [];
  if (!rx || !ry) return [{ kind: 'line', end: to }];
  const theta = degrees * Math.PI / 180;
  const c = Math.cos(theta), s = Math.sin(theta);
  const dx = (from[0] - to[0]) / 2, dy = (from[1] - to[1]) / 2;
  const u = c * dx + s * dy, v = -s * dx + c * dy;
  const radius = Math.hypot(u / rx, v / ry);
  if (radius > 1) { rx *= radius; ry *= radius; }
  const distance = (u / rx) ** 2 + (v / ry) ** 2;
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (1 - distance) / distance));
  const a = factor * rx * v / ry, b = -factor * ry * u / rx;
  const centerX = c * a - s * b + (from[0] + to[0]) / 2;
  const centerY = s * a + c * b + (from[1] + to[1]) / 2;
  let start = Math.atan2((v - b) / ry, (u - a) / rx);
  let angle = Math.atan2((-v - b) / ry, (-u - a) / rx) - start;
  if (sweep && angle < 0) angle += 2 * Math.PI;
  if (!sweep && angle > 0) angle -= 2 * Math.PI;
  const count = Math.ceil(Math.abs(angle) / (Math.PI / 2));
  const step = angle / count;
  const position = (t: number): Point => [centerX + c * rx * Math.cos(t) - s * ry * Math.sin(t),
    centerY + s * rx * Math.cos(t) + c * ry * Math.sin(t)];
  const derivative = (t: number): Point => [-c * rx * Math.sin(t) - s * ry * Math.cos(t),
    -s * rx * Math.sin(t) + c * ry * Math.cos(t)];
  const result: Segment[] = [];
  for (let index = 0; index < count; index++) {
    const end = start + step;
    const weight = 4 / 3 * Math.tan(step / 4);
    const [x1, y1] = position(start), [x2, y2] = position(end);
    const [u1, v1] = derivative(start), [u2, v2] = derivative(end);
    result.push({ kind: 'cubic', first: [x1 + u1 * weight, y1 + v1 * weight],
      second: [x2 - u2 * weight, y2 - v2 * weight], end: index === count - 1 ? to : [x2, y2] });
    start = end;
  }
  return result;
}

// SVG 2 §9.3, https://www.w3.org/TR/SVG2/paths.html#PathData.
// Smooth commands reflect the previous control only within the same curve family.
export function readSvgPath(value: string): Segment[] {
  const tokens = svgTokens(value, true);
  const segments: Segment[] = [];
  let index = 0;
  let command = '';
  let current: Point = [0, 0];
  let subpath = current;
  let cubicControl: Point | undefined;
  let quadraticControl: Point | undefined;
  const number = () => {
    const token = tokens[index++];
    if (token === undefined || /^[a-z]$/i.test(token)) throw new Error('Malformed SVG path coordinate.');
    return finite(Number(token));
  };
  const reflected = (control: Point | undefined): Point => control
    ? [2 * current[0] - control[0], 2 * current[1] - control[1]] : current;
  while (index < tokens.length) {
    if (/^[a-z]$/i.test(tokens[index]!)) command = tokens[index++]!;
    const kind = command.toUpperCase();
    if (!kind || (!segments.length && kind !== 'M')) throw new Error('Malformed SVG path. Start each path with a move.');
    const [x, y] = kind === command ? [0, 0] : current;
    const point = (): Point => [x + number(), y + number()];
    const line = (end: Point) => { segments.push({ kind: 'line', end }); current = end; };
    const cubic = (first: Point, second: Point, end: Point) => {
      segments.push({ kind: 'cubic', first, second, end });
      cubicControl = second;
      current = end;
    };
    const quadratic = (control: Point, end: Point) => {
      const one = (start: Point): Point => [start[0] + 2 / 3 * (control[0] - start[0]), start[1] + 2 / 3 * (control[1] - start[1])];
      cubic(one(current), one(end), end);
      quadraticControl = control;
    };
    switch (kind) {
      case 'M':
        current = subpath = point();
        segments.push({ kind: 'move', end: current });
        command = command === 'M' ? 'L' : 'l';
        break;
      case 'L': line(point()); break;
      case 'H': line([x + number(), current[1]]); break;
      case 'V': line([current[0], y + number()]); break;
      case 'C': cubic(point(), point(), point()); break;
      case 'S': cubic(reflected(cubicControl), point(), point()); break;
      case 'Q': quadratic(point(), point()); break;
      case 'T': quadratic(reflected(quadraticControl), point()); break;
      case 'A': {
        const rx = number(), ry = number(), degrees = number(), large = number(), sweep = number();
        const end = point();
        for (const piece of arcSegments(current, end, rx, ry, degrees, large, sweep)) segments.push(piece);
        current = end;
        break;
      }
      case 'Z': segments.push({ kind: 'close' }); current = subpath; command = ''; break;
      default: throw new Error(`Unsupported SVG path command ${command}.`);
    }
    if (kind !== 'C' && kind !== 'S') cubicControl = undefined;
    if (kind !== 'Q' && kind !== 'T') quadraticControl = undefined;
  }
  return segments;
}

export function unionBoxes(a: Box | undefined, b: Box | undefined): Box | undefined {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

export function intersectBoxes(a: Box, b: Box): Box {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y) };
}

export function rectangle(x: number, y: number, width: number, height: number): Segment[] {
  return [{ kind: 'move', end: [x, y] }, { kind: 'line', end: [x + width, y] },
    { kind: 'line', end: [x + width, y + height] }, { kind: 'line', end: [x, y + height] }, { kind: 'close' }];
}

export function svgShape(element: Element, scope: { width: number; height: number }): Segment[] | undefined {
  const length = (key: string, fallback = 0, reference = 1) => svgLength(element.getAttribute(key) ?? undefined, fallback, reference);
  const x = length('x', 0, scope.width), y = length('y', 0, scope.height);
  if (element.localName === 'path') return readSvgPath(element.getAttribute('d') ?? '');
  if (element.localName === 'rect' || element.localName === 'image') {
    const width = length('width', 0, scope.width), height = length('height', 0, scope.height);
    if (width <= 0 || height <= 0) return;
    const rx = Math.min(width / 2, Math.max(0, length('rx', length('ry'))));
    const ry = Math.min(height / 2, Math.max(0, length('ry', length('rx'))));
    if (!rx || !ry) return rectangle(x, y, width, height);
    return readSvgPath(`M ${x + rx} ${y} H ${x + width - rx} A ${rx} ${ry} 0 0 1 ${x + width} ${y + ry} ` +
      `V ${y + height - ry} A ${rx} ${ry} 0 0 1 ${x + width - rx} ${y + height} H ${x + rx} ` +
      `A ${rx} ${ry} 0 0 1 ${x} ${y + height - ry} V ${y + ry} A ${rx} ${ry} 0 0 1 ${x + rx} ${y} Z`);
  }
  if (element.localName === 'line') return [
    { kind: 'move', end: [length('x1'), length('y1')] }, { kind: 'line', end: [length('x2'), length('y2')] },
  ];
  if (element.localName === 'polygon' || element.localName === 'polyline') {
    const coords = svgNumbers(element.getAttribute('points') ?? '');
    if (coords.length % 2) throw new Error('SVG points need complete coordinate pairs.');
    const path: Segment[] = [];
    for (let index = 0; index < coords.length; index += 2)
      path.push({ kind: index === 0 ? 'move' : 'line', end: [coords[index]!, coords[index + 1]!] });
    if (element.localName === 'polygon' && path.length) path.push({ kind: 'close' });
    return path;
  }
  if (element.localName === 'circle' || element.localName === 'ellipse') {
    const cx = length('cx'), cy = length('cy');
    const rx = length(element.localName === 'circle' ? 'r' : 'rx');
    const ry = length(element.localName === 'circle' ? 'r' : 'ry');
    if (rx <= 0 || ry <= 0) return;
    return readSvgPath(`M ${cx + rx} ${cy} A ${rx} ${ry} 0 1 1 ${cx - rx} ${cy} A ${rx} ${ry} 0 1 1 ${cx + rx} ${cy} Z`);
  }
}

// SVG 2 §8.10 measures the curve's extrema in the output coordinate space.
// A Bézier control point can sit far beyond the visible curve.
export function pathBounds(segments: readonly Segment[], transform: Matrix = identity): Box | undefined {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  let current: Point = [0, 0];
  let start = current;
  const add = ([x, y]: Point) => { left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y); };
  for (const segment of segments) {
    if (segment.kind === 'close') { current = start; continue; }
    const end = apply(segment.end, transform);
    if (segment.kind === 'move') start = end;
    if (segment.kind === 'cubic') {
      const first = apply(segment.first, transform), second = apply(segment.second, transform);
      for (const axis of [0, 1] as const) {
        for (const t of stationary(current[axis], first[axis], second[axis], end[axis])) {
          if (!(t > 0 && t < 1)) continue;
          const u = 1 - t;
          const sample = (i: 0 | 1) => u ** 3 * current[i] + 3 * u ** 2 * t * first[i] + 3 * u * t ** 2 * second[i] + t ** 3 * end[i];
          add([sample(0), sample(1)]);
        }
      }
    }
    add(end);
    current = end;
  }
  return left === Infinity ? undefined : { x: left, y: top, width: right - left, height: bottom - top };
}

function stationary(start: number, first: number, second: number, end: number): number[] {
  const a = -start + 3 * first - 3 * second + end;
  const b = 2 * (start - 2 * first + second);
  const c = first - start;
  if (Math.abs(a) < 1e-14) return Math.abs(b) < 1e-14 ? [] : [-c / b];
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return [];
  // Avoid subtracting two nearly equal numbers before using the second root.
  const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(discriminant));
  return q === 0 ? [-b / (2 * a)] : [q / a, c / q];
}
