import type { Element } from '@xmldom/xmldom';
import { supportedHyperlinkTarget } from '../hyperlinks.js';
import { svgBundledFont, svgFontFamily } from './svg-fonts.js';
import { collectRegisteredSvgFonts } from './font-resources.js';
import { intersectBoxes, pathBounds, readSvgPath, rectangle, svgShape, transformPath, unionBoxes, type Segment } from './svg-path.js';
import {
  apply, children, compose, identity, readStaticSvg, svgColorHex, svgLength, svgNumbers, svgResourceStyle, svgStyle, svgTransform, svgViewport, translate,
  type Box, type Matrix, type SvgStyle,
} from './svg-scene.js';

import { readEmbeddedSvgs, svgLocalResources } from './svg-embedded.js';
import { VectorRaster, type VectorImage } from './svg-vector-raster.js';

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
  join: 'bevel' | 'miter' | 'round';
  fillRule: 'nonzero' | 'evenodd';
  miterLimit: number;
  strokeFirst: boolean;
  dash: number[];
  dashOffset: number;
}
export interface VectorPath {
  kind: 'path';
  path: Segment[];
  matrix: Matrix;
  clips: readonly VectorClip[];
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
  clips: VectorClip[];
  instance?: { width: number; height: number };
  rasterOwner?: Element;
  href?: string;
}
export interface VectorClip {
  path: Segment[];
  rule: 'nonzero' | 'evenodd';
  box: Box;
  rectangular: boolean;
}
interface VectorSceneOptions {
  rasterScale: number;
  /** Keep source paths, scoped clips and nonuniform pens for a canvas reader. */
  nativeGeometry?: boolean;
  /** The output stores image files by content hash. */
  assetFiles?: boolean;
  collectLinks?: boolean;
  pathFallbackReason?: (path: readonly Segment[], paint: VectorPaint, glyph: boolean) => string | undefined;
}
class InstanceFallback {
  constructor(readonly owner: Element, readonly reason: string) {}
}

const ignored = new Set(['defs', 'style', 'metadata', 'title', 'desc', 'script',
  'clipPath', 'linearGradient', 'radialGradient', 'filter', 'mask', 'pattern']);
const containers = new Set(['svg', 'g', 'a', 'symbol']);
const opacity = (value?: string): number => Math.max(0, Math.min(1, svgLength(value, 1)));

function sceneColor(value: string, current?: string, alpha = 1): SceneColor | null | undefined {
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

function vectorPaint({ style, matrix }: Scope, ids: ReadonlyMap<string, Element>, nativeGeometry?: boolean): VectorPaint | undefined {
  const [a, b, c, d] = matrix;
  const scale = Math.hypot(a, b), crossScale = Math.hypot(c, d);
  const stroke = sceneColor(style.stroke ?? 'none', style.color, opacity(style['stroke-opacity']));
  if (stroke === undefined || (!nativeGeometry && stroke && (Math.abs(scale - crossScale) > 1e-6 * Math.max(scale, crossScale) ||
    Math.abs(a * c + b * d) > 1e-6 * scale * crossScale))) return;
  const penScale = nativeGeometry ? 1 : scale;
  const width = svgLength(style['stroke-width'], 1);
  if (nativeGeometry && width < 0) throw new RangeError('Vector scene stroke width must be nonnegative.');
  const dash = svgNumbers(style['stroke-dasharray'] && style['stroke-dasharray'] !== 'none' ? style['stroke-dasharray'] : '');
  if (dash.some(length => length < 0)) throw new RangeError('Vector scene dash lengths must be nonnegative.');
  const cap = style['stroke-linecap'], alpha = opacity(style['fill-opacity']);
  const value = style.fill ?? 'black';
  const resource = /^url\(\s*["']?#([^\s)'"]+)["']?\s*\)$/.exec(value)?.[1];
  const fill = resource ? (nativeGeometry ? undefined : vectorGradient(ids.get(resource), matrix, alpha)) : sceneColor(value, style.color, alpha);
  if (fill === undefined) return;
  const join = style['stroke-linejoin'];
  return { fill, stroke,
    join: join === 'bevel' || join === 'round' ? join : 'miter',
    fillRule: style['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero',
    miterLimit: svgLength(style['stroke-miterlimit'], 4),
    strokeFirst: style['paint-order']?.startsWith('stroke') ?? false, width: Math.max(0, width * penScale),
    cap: cap === 'round' || cap === 'square' ? cap : 'butt',
    dash: dash.map(length => length * penScale), dashOffset: svgLength(style['stroke-dashoffset'], 0) * penScale,
  };
}

function clipFor(path: Segment[], matrix: Matrix, rule: VectorClip['rule'] = 'nonzero'): VectorClip | undefined {
  const mapped = transformPath(path, matrix), box = pathBounds(mapped);
  if (!box) return;
  let rectangular = false;
  if (mapped.length === 5 && mapped[0]?.kind === 'move' && mapped.at(-1)?.kind === 'close' &&
    mapped.slice(1, 4).every(row => row.kind === 'line')) {
    const corners = mapped.slice(0, 4).flatMap(segment => segment.kind === 'close' ? [] : [segment.end]);
    rectangular = new Set(corners.map(point => point.join(','))).size === 4 && corners.every(([x, y], index) => {
      const [nextX, nextY] = corners[(index + 1) % 4]!;
      return (x === box.x || x === box.x + box.width) && (y === box.y || y === box.y + box.height) && (x === nextX || y === nextY);
    });
  }
  return { box, rectangular, path: mapped, rule };
}

const contains = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x - 1e-7 && inner.y >= outer.y - 1e-7 &&
  inner.x + inner.width <= outer.x + outer.width + 1e-7 && inner.y + inner.height <= outer.y + outer.height + 1e-7;

function isClipped(clips: readonly VectorClip[], bounds: Box): boolean {
  return clips.some(clip => !clip.rectangular || !contains(clip.box, bounds));
}

/** Collect the already measured outlines in physical SVG pixels. Layout,
 * semantic edges and font selection have already run. */
export function svgVectorScene(svg: string, view: { width: number; height: number }, options: VectorSceneOptions) {
  const root = readStaticSvg(svg);
  const operations: (VectorPath | VectorImage)[] = [];
  const links: { href: string; bounds: Box }[] = [];
  const ids = svgLocalResources(root);
  const embedded = readEmbeddedSvgs(root, 'Vector scene');
  const embeddedIds = new Map(Array.from(embedded.values(), resource => [resource, svgLocalResources(resource)]));
  const { fonts, notices: fontNotices } = collectRegisteredSvgFonts([root, ...embedded.values()]);
  // SVG 2 §11.1.3. Layout, glyph outline and bounding box need the
  // same font metrics, including the original registered face advances.
  // https://www.w3.org/TR/SVG2/text.html#GlyphMetrics
  const fontFor = (family: string) => fonts.get(family)?.font ?? svgBundledFont(family);
  for (const element of Array.from(root.getElementsByTagName('*'))) {
    if (element.localName === 'style' && (element.textContent ?? '').replace(/@font-face\s*\{[^{}]*\}/g, '').trim())
      throw new Error('Vector scene needs explicit measured attributes.');
    if (element.localName === 'text' || element.localName === 'tspan') {
      const family = svgFontFamily(svgResourceStyle(element)['font-family']);
      if (!fontFor(family)) throw new Error(`Vector text needs a bundled or registered snapshot font: ${family}`);
    }
  }
  const page = { x: 0, y: 0, ...view };
  const { nativeGeometry } = options;
  const raster = new VectorRaster(root, page, options.rasterScale, fonts, options.assetFiles);
  const budget = (depth: number) => {
    if (++visits > 800_000 || depth > 128) throw new RangeError('Vector scene exceeds 800000 visits or 128 resource levels.');
  };
  let glyphCount = 0, textGlyphCount = 0, pathCount = 0, glyphVisits = 0, visits = 0;

  // Raster reader bounds can omit portions of stroked or clipped geometry.
  // File-based assets keep a conservative source envelope as well as the
  // measured reader extent so a localized crop cannot erase nearby ink.
  function envelope(element: Element, scope: Scope, resources = ids, depth = 0): Box | undefined {
    budget(depth);
    const name = element.localName ?? '', { matrix, style, width, height } = scope;
    if (style.display === 'none' || style.visibility === 'hidden' ||
      ignored.has(name)) return;
    const path = svgShape(element, scope);
    if (path) {
      const box = pathBounds(path, matrix);
      if (!box || !style.stroke || style.stroke === 'none') return box;
      const scale = Math.max(Math.hypot(matrix[0], matrix[1]), Math.hypot(matrix[2], matrix[3]));
      const pad = svgLength(style['stroke-width'], 1) * scale * Math.max(1, svgLength(style['stroke-miterlimit'], 4)) / 2;
      return { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad };
    }
    if (name === 'image') {
      const x = svgLength(style.x, 0, width), y = svgLength(style.y, 0, height);
      const w = svgLength(style.width, 0, width), h = svgLength(style.height, 0, height);
      if (w <= 0 || h <= 0) return;
      const base = pathBounds(rectangle(x, y, w, h), matrix);
      const resource = embedded.get(element);
      if (!resource) return base;
      const viewport = svgViewport(resource, w, h);
      const moved = compose(matrix, compose(translate(x, y), viewport.matrix));
      return unionBoxes(base, envelope(resource, { ...scope, ...viewport, matrix: moved, style: svgStyle(resource, {}) },
        embeddedIds.get(resource)!, depth + 1));
    }
    if (name === 'use') {
      const href = element.getAttribute('href') ?? element.getAttribute('xlink:href') ?? '';
      const target = resources.get(href.slice(1));
      if (!target) return;
      const offset = translate(svgLength(style.x, 0, width), svgLength(style.y, 0, height));
      const referenceMatrix = svgTransform(target.getAttribute('transform') ?? '');
      const childScope = { ...scope, matrix: compose(matrix, compose(offset, referenceMatrix)), style: svgStyle(target, style) };
      return envelope(target, childScope, resources, depth + 1);
    }
    if (name === 'text' || name === 'tspan') {
      const font = fontFor(svgFontFamily(style['font-family'])), size = svgLength(style['font-size'], 16);
      const text = element.textContent ?? '';
      if (!font || !text || size <= 0) return;
      const em = size / font.unitsPerEm;
      const advance = font.layout(text).positions.reduce((total, position) => total + position.xAdvance, 0) * em;
      const anchor = style['text-anchor'] === 'middle' ? advance / 2 : style['text-anchor'] === 'end' ? advance : 0;
      const x = svgLength(style.x, 0, width) - anchor, y = svgLength(style.y, 0, height);
      // A nested span can use different offsets and metrics. Leave extra
      // clearance around its measured advance before cropping the reader.
      return pathBounds(rectangle(x - size, y - 1.5 * size, advance + 2 * size, 2 * size), matrix);
    }
    let bounds = name === 'svg' ? pathBounds(rectangle(0, 0, width, height), matrix) : undefined;
    for (const child of children(element)) {
      const childMatrix = compose(matrix, svgTransform(child.getAttribute('transform') ?? ''));
      bounds = unionBoxes(bounds, envelope(child, { ...scope, matrix: childMatrix, style: svgStyle(child, style) }, resources, depth + 1));
    }
    return bounds;
  }

  function linkRegion(scope: Scope, geometry: Box | undefined): void {
    if (!scope.href || !geometry) return;
    let bounds = intersectBoxes(geometry, page);
    for (const clip of scope.clips) bounds = intersectBoxes(bounds, clip.box);
    if (bounds.width > 0 && bounds.height > 0) links.push({ href: scope.href, bounds });
  }

  function fallback(element: Element, scope: Scope, reason: string, extent?: Box): void {
    if (scope.rasterOwner) throw new InstanceFallback(scope.rasterOwner, reason);
    const measured = options.assetFiles ? unionBoxes(extent, envelope(element, scope)) : extent;
    const image = raster.image(element, reason, measured, !options.assetFiles && reason.startsWith('mask, filter or blend'));
    if (image) {
      operations.push(image);
      linkRegion(scope, image.bounds);
    }
  }

  function pathOperation(path: Segment[], scope: Scope, paint: VectorPaint, glyph = false, label?: string): VectorPath | undefined {
    if (!paint.fill && (!paint.stroke || !paint.width)) return;
    const { matrix, clips } = scope;
    if (path.every(segment => segment.kind === 'move')) return;
    const box = pathBounds(path, matrix);
    if (!box) return;
    const penScale = nativeGeometry ? Math.max(Math.hypot(matrix[0], matrix[1]), Math.hypot(matrix[2], matrix[3])) : 1;
    const pad = paint.stroke ? paint.width * penScale / 2 : 0;
    return { kind: 'path', path: nativeGeometry ? path : transformPath(path, matrix),
      matrix: nativeGeometry ? matrix : identity, clips: nativeGeometry ? clips : [], paint, glyph, label,
      bounds: { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad } };
  }

  function add(operation: VectorPath): void {
    operations.push(operation);
    pathCount++;
    if (operation.glyph) glyphCount++;
  }

  function addText(element: Element, scope: Scope): void {
    if (children(element).length) {
      fallback(element, scope, 'nested text layout');
      return;
    }
    const value = element.textContent ?? '';
    const { style, matrix } = scope, size = svgLength(style['font-size'], 16);
    if (!value || size <= 0) return;
    const family = svgFontFamily(style['font-family']), font = fontFor(family);
    if (!font) throw new Error(`Vector text needs a bundled or registered snapshot font: ${family}`);
    const paint = vectorPaint(scope, ids, nativeGeometry);
    if (!paint) { fallback(element, scope, 'resource text paint'); return; }
    const run = font.layout(value);
    const scale = size / font.unitsPerEm;
    const width = run.positions.reduce((total, position) => total + position.xAdvance * scale, 0);
    const anchor = style['text-anchor'] === 'middle' ? width / 2 : style['text-anchor'] === 'end' ? width : 0;
    let x = svgLength(style.x, 0, scope.width) - anchor, y = svgLength(style.y, 0, scope.height);
    const origin = x, baseline = y;
    const textPaths: VectorPath[] = [];
    let textBounds: Box | undefined;
    // Outline coordinates are in em units. Normalize the visible pen before
    // composing the glyph matrix so the canvas scale restores its SVG width.
    const glyphPaint = nativeGeometry ? { ...paint, width: paint.width / scale,
      dash: paint.dash.map(length => length / scale), dashOffset: paint.dashOffset / scale } : paint;
    // SVG 2 §11.5. A font's em square uses the opposite vertical axis.
    // Reflect the glyph around the baseline before applying the scene matrix.
    // https://www.w3.org/TR/SVG2/text.html
    const slant = style['font-style'] === 'italic' ? Math.tan(Math.PI / 15) * scale : 0;
    for (let index = 0; index < run.glyphs.length; index++) {
      if (++glyphVisits > 200_000) throw new RangeError('Vector text exceeds 200000 glyphs. Export pages.');
      const position = run.positions[index]!;
      const placement: Matrix = [scale, 0, slant, -scale, x + position.xOffset * scale, y - position.yOffset * scale];
      const path = readSvgPath(run.glyphs[index]!.path.toSVG());
      const reason = options.pathFallbackReason?.(path, paint, true);
      if (reason) { fallback(element, scope, reason); return; }
      const world = compose(matrix, placement);
      if (scope.href) textBounds = unionBoxes(textBounds, pathBounds(path, world));
      const operation = pathOperation(path, { ...scope, matrix: world }, glyphPaint, true, textPaths.length ? undefined : value);
      if (operation) {
        if (!nativeGeometry && isClipped(scope.clips, operation.bounds)) { fallback(element, scope, 'clipped font outlines'); return; }
        textPaths.push(operation);
      }
      x += position.xAdvance * scale;
      y -= position.yAdvance * scale;
    }
    for (const [decoration, offset] of [['underline', size * 0.12], ['line-through', -size * 0.32]] as const) {
      if (!style['text-decoration']?.includes(decoration)) continue;
      const line: Segment[] = [
        { kind: 'move', end: [origin, baseline + offset] },
        { kind: 'line', end: [origin + width, baseline + offset] },
      ];
      if (scope.href) textBounds = unionBoxes(textBounds, pathBounds(line, matrix));
      const operation = pathOperation(line, scope, { ...paint, fill: null, stroke: paint.fill && 'hex' in paint.fill ? paint.fill : paint.stroke,
        dash: [], width: Math.max(0.6, size * 0.055) * (nativeGeometry ? 1 : Math.hypot(matrix[0], matrix[1])) });
      if (operation) {
        if (!nativeGeometry && isClipped(scope.clips, operation.bounds)) { fallback(element, scope, 'clipped font outlines'); return; }
        textPaths.push(operation);
      }
    }
    textPaths.forEach(add);
    textGlyphCount += run.glyphs.length;
    linkRegion(scope, textBounds);
  }

  function applyClip(element: Element, scope: Scope, path: Segment[] | undefined): boolean {
    const value = scope.style['clip-path'];
    if (!value || value === 'none') return true;
    const reference = /^url\(\s*["']?#([^\s)'"]+)["']?\s*\)$/.exec(value)?.[1];
    const clip = reference ? ids.get(reference) : undefined;
    if (clip?.localName !== 'clipPath') throw new Error('Vector clips require a local clipPath.');
    let matrix = scope.matrix;
    const units = clip.getAttribute('clipPathUnits') ?? 'userSpaceOnUse';
    if (units === 'objectBoundingBox') {
      const box = path && pathBounds(path);
      if (!box) { fallback(element, scope, 'group object-bounding clip'); return false; }
      if (!box.width || !box.height) return false;
      matrix = compose(matrix, [box.width, 0, 0, box.height, box.x, box.y]);
    } else if (units !== 'userSpaceOnUse') {
      throw new Error('Vector clip units are unsupported.');
    }
    const shapes = children(clip);
    if (shapes.length !== 1) { fallback(element, scope, 'compound clip'); return false; }
    const shape = shapes[0]!;
    const geometry = svgShape(shape, units === 'objectBoundingBox' ? { width: 1, height: 1 } : scope);
    if (!geometry) { fallback(element, scope, 'complex clip'); return false; }
    const transform = compose(svgTransform(clip.getAttribute('transform') ?? ''), svgTransform(shape.getAttribute('transform') ?? ''));
    const rule = svgStyle(shape, svgStyle(clip, {}))['clip-rule'] === 'evenodd' ? 'evenodd' : 'nonzero';
    const result = clipFor(geometry, compose(matrix, transform), rule);
    if (!result || !result.box.width || !result.box.height) return false;
    scope.clips.push(result);
    return true;
  }

  function visitUse(element: Element, scope: Scope, depth: number): void {
    const href = element.getAttribute('href') ?? element.getAttribute('xlink:href') ?? '';
    const target = ids.get(href.slice(1))!;
    if (options.assetFiles && [target, ...Array.from(target.getElementsByTagName('*'))].some(item => {
      const style = svgStyle(item, {});
      return ['symbol', 'image', 'style', 'tspan'].includes(item.localName ?? '') ||
        ['filter', 'mask', 'clip-path'].some(key => style[key] && style[key] !== 'none') ||
        opacity(style.opacity) !== 1 || /url\(/.test((style.fill ?? '') + (style.stroke ?? ''));
    })) {
      fallback(element, scope, 'embedded artwork or complex resource instance');
      return;
    }
    const { style, width, height } = scope;
    const snapshot = { operations: operations.length, links: links.length, pathCount, glyphCount, textGlyphCount };
    // An appearance fallback inside a reused symbol must rasterize the
    // instance itself. Roll back any earlier native child paths from that
    // instance so its raster branch covers the correct placement exactly once.
    try {
      visit(target, { ...scope, rasterOwner: scope.rasterOwner ?? element,
        matrix: compose(scope.matrix, translate(svgLength(style.x, 0, width), svgLength(style.y, 0, height))),
        instance: ['symbol', 'svg'].includes(target.localName ?? '') ?
          { width: svgLength(style.width, width, width), height: svgLength(style.height, height, height) } : undefined,
      }, depth + 1, true);
    } catch (error) {
      if (!(error instanceof InstanceFallback) || error.owner !== element) throw error;
      operations.length = snapshot.operations;
      links.length = snapshot.links;
      ({ pathCount, glyphCount, textGlyphCount } = snapshot);
      fallback(element, scope, error.reason + ' in local instance');
    }
  }

  function visit(element: Element, parent: Scope, depth = 0, referenced = false): void {
    budget(depth);
    const name = element.localName ?? '';
    if (ignored.has(name) || (name === 'symbol' && !referenced) || element.hasAttribute('data-svg-floating-header') ||
      element.hasAttribute('data-svg-pin')) return;
    const style = svgStyle(element, parent.style);
    const alpha = opacity(style.opacity);
    if (style.display === 'none' || alpha === 0) return;
    let matrix = compose(parent.matrix, svgTransform(element.getAttribute('transform') ?? ''));
    if (Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]) < 1e-14) return;
    let { width, height } = parent;
    const clips = [...parent.clips];
    if (name === 'svg' || name === 'symbol') {
      const w = element === root ? view.width : parent.instance?.width ?? svgLength(style.width, width, width);
      const h = element === root ? view.height : parent.instance?.height ?? svgLength(style.height, height, height);
      if (w <= 0 || h <= 0) return;
      const viewport = svgViewport(element, w, h);
      const x = svgLength(style.x, 0, width), y = svgLength(style.y, 0, height);
      if (element !== root && style.overflow !== 'visible') {
        const clip = clipFor(rectangle(x, y, w, h), matrix);
        if (clip) clips.push(clip);
      }
      matrix = compose(matrix, compose(translate(x, y), viewport.matrix));
      ({ width, height } = viewport);
    }
    const href = options.collectLinks && name === 'a'
      ? element.getAttribute('href') ?? element.getAttribute('xlink:href') ?? parent.href
      : parent.href;
    if (href && !supportedHyperlinkTarget(href)) throw new Error('LaTeX link needs a supported passive URL or latex:// anchor.');
    const scope = { style, matrix, width, height, clips, rasterOwner: parent.rasterOwner, href };
    if (style.visibility === 'hidden' && !containers.has(name)) return;
    if (alpha !== 1 || ['mask', 'filter'].some(key => style[key] && style[key] !== 'none') ||
      (style['mix-blend-mode'] && style['mix-blend-mode'] !== 'normal')) {
      fallback(element, scope, alpha !== 1 ? 'atomic or group opacity' : 'mask, filter or blend');
      return;
    }
    const path = svgShape(element, scope);
    if (!applyClip(element, scope, path)) return;
    if (containers.has(name)) {
      for (const child of children(element)) visit(child, scope, depth + 1);
    } else if (name === 'use') {
      visitUse(element, scope, depth);
    } else if (name === 'text') {
      addText(element, scope);
    } else if (name === 'image') {
      const bounds = pathBounds(rectangle(svgLength(style.x, 0, width), svgLength(style.y, 0, height),
        svgLength(style.width, 0, width), svgLength(style.height, 0, height)), matrix);
      fallback(element, scope, 'embedded artwork', bounds);
    } else if (path) {
      const paint = vectorPaint(scope, ids, nativeGeometry);
      const reason = paint ? options.pathFallbackReason?.(path, paint, false) : 'resource paint or anisotropic pen';
      if (reason || !paint) { fallback(element, scope, reason!, pathBounds(path, matrix)); return; }
      const operation = pathOperation(path, scope, paint);
      if (operation && !nativeGeometry && isClipped(clips, operation.bounds)) {
        fallback(element, scope, 'crossing or nonrectangular clip', pathBounds(path, matrix));
      } else {
        if (operation) add(operation);
        if (href) linkRegion(scope, pathBounds(path, matrix));
      }
    } else {
      throw new Error(`Vector scene primitive is unsupported: ${name}`);
    }
  }

  visit(root, { ...view, matrix: identity, style: {}, clips: nativeGeometry ? [] : [{ box: page, rectangular: true, rule: 'nonzero', path: rectangle(0, 0, view.width, view.height) }] });
  return { root, operations, links, pathCount, glyphCount, textGlyphCount, fontNotices };
}
