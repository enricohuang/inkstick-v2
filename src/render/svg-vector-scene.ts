import type { Element } from '@xmldom/xmldom';
import { svgBundledFonts, svgFontFamily } from './svg-fonts.js';
import { pathBounds, readSvgPath, svgShape, type Segment } from './svg-path.js';
import {
  apply, children, compose, identity, readStaticSvg, svgColorHex, svgLength, svgNumbers, svgResourceStyle, svgStyle, svgTransform, svgViewport, translate,
  type Box, type Matrix, type SvgStyle,
} from './svg-scene.js';

export interface SceneColor { hex: string; alpha: number }
export interface VectorGradient {
  from: SceneColor;
  to: SceneColor;
  direction: 'horizontal' | 'vertical';
}
export interface VectorPaint {
  fill: SceneColor | VectorGradient | null;
  stroke: SceneColor | null;
  width: number;
  cap: 'butt' | 'round' | 'square';
  dash: number[];
  dashOffset: number;
}
export interface VectorPath {
  path: Segment[];
  paint: VectorPaint;
  bounds: Box;
  glyph: boolean;
  label?: string;
}
interface Scope {
  matrix: Matrix;
  style: SvgStyle;
  width: number;
  height: number;
}

const ignored = new Set(['defs', 'style', 'metadata', 'title', 'desc', 'script',
  'clipPath', 'linearGradient', 'radialGradient', 'filter', 'mask', 'pattern', 'symbol']);
const containers = new Set(['svg', 'g', 'a']);
const opacity = (value?: string): number => Math.max(0, Math.min(1, svgLength(value, 1)));

function sceneColor(value: string, current?: string, alpha = 1): SceneColor | null {
  if (value === 'currentColor') value = current ?? 'black';
  if (value === 'none' || value === 'transparent') return null;
  const hex = svgColorHex(value);
  if (hex) return { hex: hex.slice(0, 7).toLowerCase(), alpha: hex.length === 9 ? alpha * parseInt(hex.slice(7), 16) / 255 : alpha };
  const components = /^rgb\(([^()]+)\)$/i.exec(value)?.[1]?.trim().split(/[\s,]+/);
  if (components?.length === 3) {
    const channels = components.map(component => svgLength(component, 0, 255));
    if (channels.every(channel => channel >= 0 && channel <= 255)) {
      return { hex: '#' + channels.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join(''), alpha };
    }
  }
  throw new Error(`Vector scene needs an explicit solid color: ${value}`);
}

// SVG 2 §§14.2.1 and 14.2.4. This scene leaves complex paint resources to
// its consumer. The two stops of an axis-aligned bounding-box gradient
// map directly to the legacy shape palette and transparency cells.
// https://www.w3.org/TR/SVG2/pservers.html#LinearGradients
function vectorGradient(resource: Element | undefined, matrix: Matrix, alpha: number): VectorGradient | undefined {
  if (resource?.localName !== 'linearGradient' || matrix[1] || matrix[2] || matrix[0] <= 0 || matrix[3] <= 0) return;
  const style = svgResourceStyle(resource);
  if (style.gradientTransform || style.href || style['xlink:href'] || (style.spreadMethod ?? 'pad') !== 'pad' ||
    (style.gradientUnits ?? 'objectBoundingBox') !== 'objectBoundingBox') return;
  const stops = children(resource);
  if (stops.length !== 2 || stops.some(stop => stop.localName !== 'stop')) return;
  const [start, end] = stops.map(stop => svgStyle(stop, style));
  if (svgLength(start!.offset, 0) !== 0 || svgLength(end!.offset, 1) !== 1) return;
  const [from, to] = [start!, end!].map(stop => sceneColor(stop['stop-color'] ?? 'black', stop.color, alpha * opacity(stop['stop-opacity'])));
  if (!from || !to || svgLength(style.x1, 0) || svgLength(style.y1, 0)) return;
  const x = svgLength(style.x2, 1), y = svgLength(style.y2, 0);
  if (x === 1 && y === 0) return { from, to, direction: 'horizontal' };
  if (x === 0 && y === 1) return { from, to, direction: 'vertical' };
}

function vectorPaint({ style, matrix }: Scope, ids: ReadonlyMap<string, Element>): VectorPaint {
  const [a, b, c, d] = matrix;
  const scale = Math.hypot(a, b), crossScale = Math.hypot(c, d);
  const stroke = sceneColor(style.stroke ?? 'none', style.color, opacity(style['stroke-opacity']));
  if (stroke && Math.abs(scale - crossScale) > 1e-6 * Math.max(scale, crossScale))
    throw new Error('Vector scene needs a uniformly scaled pen.');
  const dash = svgNumbers(style['stroke-dasharray'] && style['stroke-dasharray'] !== 'none' ? style['stroke-dasharray'] : '');
  if (dash.some(length => length < 0)) throw new RangeError('Vector scene dash lengths must be nonnegative.');
  const cap = style['stroke-linecap'], alpha = opacity(style['fill-opacity']);
  const value = style.fill ?? 'black';
  const resource = /^url\(\s*["']?#([^\s)'"]+)["']?\s*\)$/.exec(value)?.[1];
  const fill = resource ? vectorGradient(ids.get(resource), matrix, alpha) : sceneColor(value, style.color, alpha);
  if (fill === undefined) throw new Error('Vector scene needs a two-stop orthogonal fill or an explicit solid color.');
  return { fill, stroke, width: Math.max(0, svgLength(style['stroke-width'], 1) * scale),
    cap: cap === 'round' || cap === 'square' ? cap : 'butt',
    dash: dash.map(length => length * scale), dashOffset: svgLength(style['stroke-dashoffset'], 0) * scale,
  };
}

function transformPath(path: readonly Segment[], matrix: Matrix): Segment[] {
  return path.map(segment => {
    if (segment.kind === 'close') return segment;
    if (segment.kind === 'cubic') return { kind: 'cubic', first: apply(segment.first, matrix),
      second: apply(segment.second, matrix), end: apply(segment.end, matrix) };
    return { kind: segment.kind, end: apply(segment.end, matrix) };
  });
}

/** Collect the already measured outlines in physical SVG pixels for drawing
 * transports. Layout, semantic edges and font selection have already run. */
export function svgVectorScene(svg: string, view: { width: number; height: number }) {
  const root = readStaticSvg(svg);
  const operations: VectorPath[] = [];
  const ids = new Map(Array.from(root.getElementsByTagName('*')).flatMap(element => {
    const id = element.getAttribute('id');
    return id ? [[id, element] as const] : [];
  }));
  const fonts = svgBundledFonts();
  for (const style of Array.from(root.getElementsByTagName('style'))) {
    if ((style.textContent ?? '').replace(/@font-face\s*\{[^{}]*\}/g, '').trim())
      throw new Error('Vector scene needs explicit measured attributes.');
  }
  let glyphCount = 0, glyphVisits = 0, visits = 0;

  function add(path: Segment[], matrix: Matrix, paint: VectorPaint, glyph = false, label?: string): void {
    if (!paint.fill && (!paint.stroke || !paint.width)) return;
    const transformed = transformPath(path, matrix);
    const box = pathBounds(transformed);
    if (!box || transformed.every(segment => segment.kind === 'move')) return;
    const pad = paint.stroke ? paint.width / 2 : 0;
    operations.push({ path: transformed, paint, glyph, label,
      bounds: { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad } });
    if (glyph) glyphCount++;
  }

  function addText(element: Element, scope: Scope, paint: VectorPaint): void {
    if (children(element).length) throw new Error('Vector scene needs flat text runs.');
    const value = element.textContent ?? '';
    const { style, matrix } = scope, size = svgLength(style['font-size'], 16);
    if (!value || size <= 0) return;
    const family = svgFontFamily(style['font-family']), font = fonts.get(family);
    if (!font) throw new Error(`Vector text needs a bundled or registered snapshot font: ${family}`);
    const run = font.layout(value);
    const scale = size / font.unitsPerEm;
    const width = run.positions.reduce((total, position) => total + position.xAdvance * scale, 0);
    const anchor = style['text-anchor'] === 'middle' ? width / 2 : style['text-anchor'] === 'end' ? width : 0;
    let x = svgLength(style.x, 0, scope.width) - anchor, y = svgLength(style.y, 0, scope.height);
    const origin = x, baseline = y;
    const before = operations.length;
    // SVG 2 §11.5. Text is positioned from the captured baseline. A font's
    // em square uses the opposite vertical axis, so reflect each glyph here.
    // https://www.w3.org/TR/SVG2/text.html
    const slant = style['font-style'] === 'italic' ? Math.tan(Math.PI / 15) * scale : 0;
    for (let index = 0; index < run.glyphs.length; index++) {
      if (++glyphVisits > 200_000) throw new RangeError('Vector text exceeds 200000 glyphs. Export pages.');
      const position = run.positions[index]!;
      const placement: Matrix = [scale, 0, slant, -scale, x + position.xOffset * scale, y - position.yOffset * scale];
      add(readSvgPath(run.glyphs[index]!.path.toSVG()), compose(matrix, placement), paint, true,
        operations.length === before ? value : undefined);
      x += position.xAdvance * scale;
      y -= position.yAdvance * scale;
    }
    for (const [decoration, offset] of [['underline', size * 0.12], ['line-through', -size * 0.32]] as const) {
      if (!style['text-decoration']?.includes(decoration)) continue;
      const line: Segment[] = [
        { kind: 'move', end: [origin, baseline + offset] },
        { kind: 'line', end: [origin + width, baseline + offset] },
      ];
      add(line, matrix, { ...paint, fill: null, stroke: paint.fill && 'hex' in paint.fill ? paint.fill : paint.stroke, dash: [],
        width: Math.max(0.6, size * 0.055) * Math.hypot(matrix[0], matrix[1]) });
    }
  }

  function visit(element: Element, parent: Scope, depth = 0): void {
    if (++visits > 800_000 || depth > 128) throw new RangeError('Vector scene exceeds 800000 visits or 128 resource levels.');
    const name = element.localName ?? '';
    if (ignored.has(name) || element.hasAttribute('data-svg-floating-header') || element.hasAttribute('data-svg-pin')) return;
    const style = svgStyle(element, parent.style);
    if (style.display === 'none' || opacity(style.opacity) === 0) return;
    let matrix = compose(parent.matrix, svgTransform(element.getAttribute('transform') ?? ''));
    if (Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]) < 1e-14) return;
    let width = parent.width, height = parent.height;
    if (name === 'svg') {
      const nestedWidth = element === root ? view.width : svgLength(style.width, width, width);
      const nestedHeight = element === root ? view.height : svgLength(style.height, height, height);
      if (nestedWidth <= 0 || nestedHeight <= 0) return;
      const viewport = svgViewport(element, nestedWidth, nestedHeight);
      const offset = translate(svgLength(style.x, 0, width), svgLength(style.y, 0, height));
      matrix = compose(matrix, compose(offset, viewport.matrix));
      ({ width, height } = viewport);
    }
    const scope = { style, matrix, width, height };
    if (opacity(style.opacity) !== 1 || ['mask', 'filter', 'clip-path'].some(key => style[key] && style[key] !== 'none'))
      throw new Error('Vector scene needs a static branch without clips or effects.');
    if (containers.has(name)) {
      for (const child of children(element)) visit(child, scope, depth + 1);
    } else if (style.visibility !== 'hidden') {
      const path = svgShape(element, scope);
      if (name === 'text') addText(element, scope, vectorPaint(scope, ids));
      else if (path) add(path, matrix, vectorPaint(scope, ids));
      else throw new Error(`Vector scene primitive is unsupported: ${name}`);
    }
  }

  visit(root, { ...view, matrix: identity, style: {} });
  return { root, operations, pathCount: operations.length, glyphCount };
}
