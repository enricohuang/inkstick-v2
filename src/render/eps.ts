import type { Element } from '@xmldom/xmldom';
import { emojiArtifactNotice, svgHasEmojiLicense } from '../emoji-license.js';
import { mathArtifactNotice, svgHasMathLicense } from '../math-license.js';
import { extractDiagramMetadata, maxImageBytes } from '../image-metadata.js';
import { svgBundledFont, svgBundledFontNotices, svgFontFamily } from './svg-fonts.js';
import { cjkFontPaths, svgHasCjkFontNotice } from './cjk-fonts.js';
import { pathBounds, readSvgPath, rectangle, svgShape, unionBoxes, type Segment } from './svg-path.js';
import {
  children, compose, identity, readStaticSvg, svgLength, svgNumbers, svgResourceStyle, svgStyle, svgTransform, svgViewport, translate,
  type Box, type Matrix, type SvgStyle,
} from './svg-scene.js';
import { svgPrintViewport } from './svg-print-viewport.js';
import { EpsFonts } from './eps-fonts.js';
import { EpsGradients, epsColor, localPaintId, type EpsGradient } from './eps-gradients.js';
import { epsRasterPatches } from './eps-raster.js';
import { readEmbeddedSvgs } from './svg-embedded.js';
import { postscriptNumber as number, postscriptOperands as operands, postscriptPath as pathCode } from './postscript.js';
import { collectRegisteredSvgFonts, type EmbeddedFace } from './font-resources.js';

export interface EpsViewport {
  width: number;
  height: number;
  svgWidth: number;
  svgHeight: number;
  dpi: number;
  units: 'PostScript points (1/72 inch)';
}
export const maxEpsPagePoints = 14_400;
export interface EpsOptions { text?: 'outlines' | 'selectable'; rasterScale?: number }

/** Apply authored pixel density to the measured dimensions before rounding DSC bounds. */
export function svgEpsViewport(svg: string): EpsViewport {
  return { ...svgPrintViewport(svg, 'EPS', maxEpsPagePoints), units: 'PostScript points (1/72 inch)' };
}

interface Context {
  width: number;
  height: number;
  style: SvgStyle;
  world: Matrix;
  composite?: boolean;
  instance?: { width: number; height: number };
}
const suppressed = new Set(['defs', 'style', 'metadata', 'title', 'desc', 'script', 'clipPath', 'linearGradient', 'radialGradient', 'pattern']);
type EpsPaint = EpsGradient & { pattern?: string };
const groups = new Set(['svg', 'symbol', 'a', 'g']);

const concat = (matrix: Matrix) => `[${operands(matrix)}] concat`;

function rgb(value: string, current?: string): number[] | undefined {
  const color = epsColor(value, current);
  if (color.alpha > 0 && color.alpha < 1) throw unsupportedComposition();
  return color.alpha > 0 ? color.rgb : undefined;
}

function unsupportedComposition(): Error {
  return new Error('EPS paint needs a supported compositing mode.');
}

function partialPaint(value: string | undefined, current: string | undefined): boolean {
  if (value === 'currentColor') value = current;
  if (!value) return false;
  if (/^(?:url|rgba)\(/.test(value)) return true;
  const { alpha } = epsColor(value, current);
  return alpha > 0 && alpha < 1;
}

function needsComposite(style: SvgStyle, hasGeometry: boolean, fill: EpsPaint | undefined, stroke: EpsPaint | undefined): boolean {
  const opacity = svgLength(style.opacity, 1);
  if (opacity > 0 && opacity < 1 || ['filter', 'mask'].some(key => style[key] !== undefined && style[key] !== 'none')) return true;
  if (!hasGeometry) return false;
  const fillOpacity = svgLength(style['fill-opacity'], 1), strokeOpacity = svgLength(style['stroke-opacity'], 1);
  return fillOpacity > 0 && style.fill !== 'none' && (fillOpacity < 1 || (!fill && partialPaint(style.fill, style.color))) ||
    strokeOpacity > 0 && svgLength(style['stroke-width'], 1) > 0 && Boolean(style.stroke && style.stroke !== 'none') &&
      (strokeOpacity < 1 || (!stroke && partialPaint(style.stroke, style.color)));
}

function expand(bounds: Box, horizontal: number, vertical = horizontal): Box {
  return { x: bounds.x - horizontal, y: bounds.y - vertical,
    width: bounds.width + 2 * horizontal, height: bounds.height + 2 * vertical };
}

class EpsWriter {
  readonly output: string[] = [];
  readonly patches: Box[] = [];
  private readonly ids = new Map<string, Element>();
  private readonly active = new Set<Element>();
  private readonly gradients = new EpsGradients(this.ids);
  private readonly activePatterns = new Set<Element>();
  constructor(
    private readonly root: Element,
    private readonly fontSubsets: EpsFonts | undefined,
    private readonly embeddedSvgs: ReadonlyMap<Element, Element>,
    private readonly fonts: ReadonlyMap<string, EmbeddedFace>,
    private readonly budget = { visits: 0 },
  ) {
    for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
      if (element.hasAttribute('id')) this.ids.set(element.getAttribute('id')!, element);
      if (element.localName === 'style' && (element.textContent ?? '').replace(/@font-face\s*\{[^{}]*\}/g, '').trim())
        throw new Error('EPS styles need explicit SVG attributes and static font resources.');
    }
  }

  private clip(local: Segment[] | undefined, ctx: Context): boolean {
    const value = ctx.style['clip-path'];
    if (!value || value === 'none') return false;
    const id = /^url\(\s*["']?#([^\s)'" ]+)["']?\s*\)$/.exec(value)?.[1];
    const clip = id && this.ids.get(id);
    if (!clip || clip.localName !== 'clipPath') throw new Error('EPS clip-path must reference a local clipPath.');
    // CSS Masking Level 1 §6.1. Object units map into the owning shape's
    // unpainted bounds. Stroke and already active clipping cannot change them.
    // https://www.w3.org/TR/css-masking-1/#ClipPathElement
    const matrix = svgTransform(clip.getAttribute('transform') ?? '');
    const objectUnits = clip.getAttribute('clipPathUnits') === 'objectBoundingBox';
    const candidates = children(clip).filter(child => !suppressed.has(child.localName ?? ''));
    if (candidates.length > 1 || clip.hasAttribute('clip-path')) return true;
    const [shape] = candidates;
    if (!shape) { this.output.push('newpath clip newpath'); return false; }
    const clipStyle = svgStyle(shape, svgStyle(clip, {}));
    if (clipStyle['clip-path']) return true;
    if (clipStyle.display === 'none' || clipStyle.visibility === 'hidden') { this.output.push('newpath clip newpath'); return false; }
    let coordinates = matrix;
    if (objectUnits) {
      const box = local && pathBounds(local);
      if (!box) return true;
      coordinates = compose(matrix, [box.width, 0, 0, box.height, box.x, box.y]);
    }
    const path = svgShape(shape, objectUnits ? { width: 1, height: 1 } : ctx);
    if (!path) return true;
    this.output.push(pathCode(path, compose(coordinates, svgTransform(shape.getAttribute('transform') ?? ''))),
      clipStyle['clip-rule'] === 'evenodd' ? 'eoclip newpath' : 'clip newpath');
    return false;
  }

  // Filter Effects Level 1 §8, https://www.w3.org/TR/filter-effects-1/#FilterEffectsRegion.
  // The effect region can extend beyond the source's painted bounds.
  private filterBounds(value: string, ink: Box, ctx: Context): Box {
    const id = /^url\(\s*["']?#([^\s)'" ]+)["']?\s*\)$/.exec(value)?.[1];
    const filter = id && this.ids.get(id);
    if (!filter || filter.localName !== 'filter') throw new Error('EPS filters must reference a local filter.');
    const attributes = svgStyle(filter, {});
    if (attributes.filterUnits === 'userSpaceOnUse') {
      const x = svgLength(attributes.x, -ctx.width / 10, ctx.width);
      const y = svgLength(attributes.y, -ctx.height / 10, ctx.height);
      const width = svgLength(attributes.width, ctx.width * 1.2, ctx.width);
      const height = svgLength(attributes.height, ctx.height * 1.2, ctx.height);
      return unionBoxes(ink, pathBounds(rectangle(x, y, width, height), ctx.world))!;
    }
    const x = svgLength(attributes.x, -0.1), y = svgLength(attributes.y, -0.1);
    const width = svgLength(attributes.width, 1.2), height = svgLength(attributes.height, 1.2);
    const filterBox = { x: ink.x + ink.width * x, y: ink.y + ink.height * y, width: ink.width * width, height: ink.height * height };
    return unionBoxes(ink, filterBox)!;
  }

  // SVG 2 §12.3, https://www.w3.org/TR/SVG2/embedded.html#ImageElement.
  // An image's viewport clips the embedded document. Its IDs remain scoped
  // to that document, even when the parent has the same literal names.
  private inlineSvg(image: Element, source: Element, ctx: Context, depth: number): void {
    const x = svgLength(ctx.style.x, 0, ctx.width), y = svgLength(ctx.style.y, 0, ctx.height);
    const width = svgLength(ctx.style.width, 0, ctx.width), height = svgLength(ctx.style.height, 0, ctx.height);
    if (width <= 0 || height <= 0) return;
    if (!source.hasAttribute('viewBox')) {
      const intrinsicWidth = svgLength(source.getAttribute('width') ?? undefined, width, width);
      const intrinsicHeight = svgLength(source.getAttribute('height') ?? undefined, height, height);
      if (intrinsicWidth > 0 && intrinsicHeight > 0) source.setAttribute('viewBox', `0 0 ${intrinsicWidth} ${intrinsicHeight}`);
    }
    const preserve = image.getAttribute('preserveAspectRatio');
    if (preserve) source.setAttribute('preserveAspectRatio', preserve);
    const movement = translate(x, y);
    this.output.push(pathCode(rectangle(x, y, width, height)), 'clip newpath', concat(movement));
    const writer = new EpsWriter(source, this.fontSubsets, this.embeddedSvgs, this.fonts, this.budget);
    writer.write(source, { width, height, style: {}, world: compose(ctx.world, movement) }, depth + 1);
    for (const line of writer.output) this.output.push(line);
    for (const patch of writer.patches) this.patches.push(patch);
  }

  private readPaint(value: string | undefined, path: readonly Segment[], ctx: Context, depth: number): EpsPaint | undefined {
    const id = localPaintId(value);
    if (!id) return;
    const resource = this.ids.get(id);
    if (!resource) throw new Error('EPS paint resources must resolve inside the SVG.');
    if (resource.localName === 'linearGradient' || resource.localName === 'radialGradient') return this.gradients.read(resource, resource.localName, path, ctx);
    if (resource.localName === 'pattern') return this.pattern(resource, path, ctx, depth);
    throw new Error(`Unsupported EPS paint resource ${resource.localName}.`);
  }

  // SVG 2 §14.3 defines a tile viewport and transform. PostScript Language
  // Reference 3rd ed. §4.9.2 uses a colored Type 1 PaintProc for that cell.
  // https://www.w3.org/TR/SVG2/pservers.html#Patterns
  private pattern(resource: Element, path: readonly Segment[], scope: Context, depth: number): EpsPaint | undefined {
    if (this.activePatterns.has(resource)) throw new Error('EPS contains a cyclic pattern reference.');
    const style = svgResourceStyle(resource);
    if (style.patternUnits !== 'userSpaceOnUse') throw new Error('EPS patterns currently need userSpaceOnUse units.');
    const width = svgLength(style.width, 0, scope.width), height = svgLength(style.height, 0, scope.height);
    if (width <= 0 || height <= 0) throw new RangeError('EPS pattern dimensions must be positive.');
    // Templates and partial cell paint need the normal SVG reader. An opaque
    // cell can reuse the same vector operations as the rest of the page.
    if (style.href || style['xlink:href'] || needsComposite(style, false, undefined, undefined)) return;
    const x = svgLength(style.x, 0, scope.width), y = svgLength(style.y, 0, scope.height);
    const tileMatrix = compose(svgTransform(style.patternTransform ?? ''), translate(x, y));
    if (Math.abs(tileMatrix[0] * tileMatrix[3] - tileMatrix[1] * tileMatrix[2]) < 1e-14) return;
    const viewport = svgViewport(resource, width, height);
    let contentMatrix = viewport.matrix;
    if (!resource.hasAttribute('viewBox') && style.patternContentUnits === 'objectBoundingBox') {
      const shape = pathBounds(path);
      if (!shape || shape.width <= 0 || shape.height <= 0) return {};
      contentMatrix = [shape.width, 0, 0, shape.height, 0, 0];
    }
    const start = this.output.length, patch = this.patches.length;
    this.activePatterns.add(resource);
    try {
      this.output.push(concat(contentMatrix));
      const context: Context = { width: viewport.width, height: viewport.height, style, world: contentMatrix };
      for (const child of children(resource)) this.write(child, context, depth + 1);
      const body = this.output.splice(start).join('\n');
      if (this.patches.length > patch) { this.patches.splice(patch); return; }
      return { pattern: `/Pattern setcolorspace << /PatternType 1 /PaintType 1 /TilingType 1 ` +
        `/BBox [0 0 ${operands([width, height])}] /XStep ${number(width)} /YStep ${number(height)} ` +
        `/PaintProc { pop\n${body}\n} bind >> [${operands(tileMatrix)}] makepattern setpattern` };
    } finally {
      this.activePatterns.delete(resource);
    }
  }

  private paint(style: SvgStyle, outline: string, fillPaint?: EpsPaint, strokePaint?: EpsPaint): void {
    const fillOpacity = svgLength(style['fill-opacity'], 1), strokeOpacity = svgLength(style['stroke-opacity'], 1);
    const width = svgLength(style['stroke-width'], 1);
    const strokeVisible = strokeOpacity > 0 && width > 0;
    const fill = fillOpacity === 0 ? undefined : fillPaint ? fillPaint.solid : rgb(style.fill ?? 'black', style.color);
    const stroke = !strokeVisible ? undefined : strokePaint ? strokePaint.solid : rgb(style.stroke ?? 'none', style.color);
    const fillShade = fillOpacity === 0 ? undefined : fillPaint?.shading;
    const strokeShade = strokeVisible ? strokePaint?.shading : undefined;
    const fillPattern = fillOpacity === 0 ? undefined : fillPaint?.pattern;
    const strokePattern = strokeVisible ? strokePaint?.pattern : undefined;
    if (!fill && !fillShade && !fillPattern && ((!stroke && !strokeShade && !strokePattern) || width <= 0)) return;
    let fillCode: string | undefined;
    let strokeCode: string | undefined;
    if (fill) fillCode = `${operands(fill)} setrgbcolor ${style['fill-rule'] === 'evenodd' ? 'eofill' : 'fill'}`;
    if (fillPattern) fillCode = `${fillPattern} ${style['fill-rule'] === 'evenodd' ? 'eofill' : 'fill'}`;
    if (fillShade) fillCode = `${style['fill-rule'] === 'evenodd' ? 'eoclip' : 'clip'} newpath ${concat(fillPaint!.matrix!)} ${fillShade}`;
    if ((stroke || strokeShade || strokePattern) && width > 0) {
      const cap = style['stroke-linecap'] === 'round' ? 1 : style['stroke-linecap'] === 'square' ? 2 : 0;
      const join = style['stroke-linejoin'] === 'round' ? 1 : style['stroke-linejoin'] === 'bevel' ? 2 : 0;
      const miter = Math.max(1, svgLength(style['stroke-miterlimit'], 4));
      const pattern = style['stroke-dasharray'];
      const dash = pattern && pattern !== 'none' ? svgNumbers(pattern) : [];
      if (dash.some(length => length < 0)) throw new Error('EPS stroke dashes must be nonnegative.');
      const spacing = dash.some(length => length > 0) ? operands(dash) : '';
      const pen = `${number(width)} setlinewidth ${cap} setlinecap ${join} setlinejoin ` +
        `${number(miter)} setmiterlimit [${spacing}] ${number(svgLength(style['stroke-dashoffset'], 0))} setdash`;
      strokeCode = strokePattern ? `${strokePattern} ${pen} stroke` : strokeShade ? `${pen} strokepath clip newpath ${concat(strokePaint!.matrix!)} ${strokeShade}`
        : `${operands(stroke!)} setrgbcolor ${pen} stroke`;
    }
    const order = style['paint-order']?.trimStart().startsWith('stroke') ? [strokeCode, fillCode] : [fillCode, strokeCode];
    this.output.push(outline);
    const actual = order.filter((draw): draw is string => draw !== undefined);
    if (actual.length === 2) this.output.push('gsave', actual[0]!, 'grestore');
    this.output.push(actual.at(-1)!);
  }

  private text(element: Element, { style, world, composite }: Context): Box | undefined {
    if (children(element).length) throw new Error('EPS text needs explicit measured rows. Split nested SVG text into rows.');
    const value = element.textContent ?? '';
    const size = svgLength(style['font-size'], 16);
    if (!value || size <= 0) return;
    const family = svgFontFamily(style['font-family']);
    const font = this.fonts.get(family)?.font ?? svgBundledFont(family);
    if (!font) throw new Error(`EPS text needs a bundled or registered snapshot font: ${family}`);
    const scale = size / font.unitsPerEm;
    const run = font.layout(value);
    const width = run.positions.reduce((sum, position) => sum + position.xAdvance, 0) * scale;
    const align = style['text-anchor'];
    let x = svgLength(style.x, 0) - (align === 'middle' ? width / 2 : align === 'end' ? width : 0);
    let y = svgLength(style.y, 0);
    const bounds = pathBounds(rectangle(x, y - font.ascent * scale, width, (font.ascent - font.descent) * scale), world);
    if (composite) return bounds;
    const italic = style['font-style'] === 'italic' ? Math.tan(Math.PI / 15) * scale : 0;
    const fillOpacity = svgLength(style['fill-opacity'], 1);
    const selectableFill = this.fontSubsets && fillOpacity > 0 ? rgb(style.fill ?? 'black', style.color) : undefined;
    const strokeStyle = { ...style, fill: 'none' };
    const strokeFirst = style['paint-order']?.trimStart().startsWith('stroke');
    for (const [index, glyph] of run.glyphs.entries()) {
      const { xAdvance, yAdvance, xOffset, yOffset } = run.positions[index]!;
      const left = x + xOffset * scale, baseline = y - yOffset * scale;
      const path = glyph.path.commands.length ? readSvgPath(glyph.path.toSVG()) : [];
      if (selectableFill) {
        if (fillOpacity < 1) throw unsupportedComposition();
        const outline = path.length && style.stroke && style.stroke !== 'none'
          ? pathCode(path, [scale, 0, italic, -scale, left, baseline]) : undefined;
        if (outline && strokeFirst) this.paint(strokeStyle, outline);
        this.output.push(`${operands(selectableFill)} setrgbcolor`,
          this.fontSubsets!.show(family, font, glyph, path, [size, 0, italic * font.unitsPerEm, -size, 0, 0], left, baseline));
        if (outline && !strokeFirst) this.paint(strokeStyle, outline);
      } else if (path.length) {
        this.paint(style, pathCode(path, [scale, 0, italic, -scale, left, baseline]));
      }
      x += xAdvance * scale;
      y -= yAdvance * scale;
    }
    return bounds;
  }

  write(element: Element, parent: Context, depth = 0, fromUse = false): Box | undefined {
    if (++this.budget.visits > 800_000 || depth > 128) throw new RangeError('EPS scene exceeds the 800000-visit/128-level resource budget.');
    if (this.active.has(element)) throw new Error('EPS SVG contains a cyclic local reference.');
    const name = element.localName ?? '';
    if (suppressed.has(name) || (name === 'symbol' && !fromUse)) return;
    const style = svgStyle(element, parent.style);
    const opacity = svgLength(style.opacity, 1);
    if (style.display === 'none' || opacity === 0 || (style.visibility === 'hidden' && !groups.has(name))) return;
    const transform = svgTransform(element.getAttribute('transform') ?? '');
    if (Math.abs(transform[0] * transform[3] - transform[1] * transform[2]) < 1e-14) return;
    this.active.add(element);
    this.output.push('gsave');
    if (transform !== identity) this.output.push(concat(transform));
    try {
      let ctx: Context = { ...parent, style, world: compose(parent.world, transform) };
      if (name === 'svg' || name === 'symbol') {
        const width = element === this.root ? parent.width : parent.instance?.width ?? svgLength(style.width, parent.width, parent.width);
        const height = element === this.root ? parent.height : parent.instance?.height ?? svgLength(style.height, parent.height, parent.height);
        if (width <= 0 || height <= 0) return;
        const x = svgLength(style.x, 0, parent.width), y = svgLength(style.y, 0, parent.height);
        if (element !== this.root && style.overflow !== 'visible')
          this.output.push(pathCode(rectangle(x, y, width, height)), 'clip newpath');
        const view = svgViewport(element, width, height);
        const viewport = compose(translate(x, y), view.matrix);
        this.output.push(concat(viewport));
        ctx = { ...ctx, instance: undefined, width: view.width, height: view.height, world: compose(ctx.world, viewport) };
      }
      const path = svgShape(element, ctx);
      const clipNeedsComposite = this.clip(path, ctx);
      const reference = this.embeddedSvgs.get(element);
      const simpleSvg = reference && !['tspan', 'filter', 'mask'].some(tag => reference.getElementsByTagName(tag).length) &&
        hasMeasuredImageStyles(reference);
      const geometric = path && name !== 'image';
      const fill = geometric && svgLength(style['fill-opacity'], 1) > 0
        ? this.readPaint(style.fill, path, ctx, depth) : undefined;
      const stroke = geometric && svgLength(style['stroke-opacity'], 1) > 0 && svgLength(style['stroke-width'], 1) > 0
        ? this.readPaint(style.stroke, path, ctx, depth) : undefined;
      const localComposite = clipNeedsComposite || needsComposite(style, Boolean(geometric) || name === 'text', fill, stroke) ||
        (name === 'image' && !simpleSvg);
      ctx.composite = ctx.composite || localComposite;
      let bounds: Box | undefined;
      if (name === 'use') {
        const href = element.getAttribute('href') || element.getAttribute('xlink:href') || '';
        const resource = href.startsWith('#') && this.ids.get(href.slice(1));
        if (!resource) throw new Error('EPS use references must resolve inside the SVG.');
        const instance = resource.localName === 'symbol' || resource.localName === 'svg' ? {
          width: svgLength(style.width, ctx.width, ctx.width), height: svgLength(style.height, ctx.height, ctx.height),
        } : undefined;
        const movement = translate(svgLength(style.x, 0, ctx.width), svgLength(style.y, 0, ctx.height));
        this.output.push(concat(movement));
        bounds = this.write(resource, { ...ctx, world: compose(ctx.world, movement), instance }, depth + 1, true);
      } else if (groups.has(name)) {
        for (const child of children(element)) bounds = unionBoxes(bounds, this.write(child, ctx, depth + 1));
      } else if (name === 'text') bounds = this.text(element, ctx);
      else if (name === 'image' && simpleSvg) {
        if (!ctx.composite) this.inlineSvg(element, reference, ctx, depth);
        if (path?.length) bounds = pathBounds(path, ctx.world);
      } else if (path?.length) {
        bounds = pathBounds(path, ctx.world);
        if (!ctx.composite) this.paint(style, pathCode(path), fill, stroke);
      } else if (!path && !['rect', 'circle', 'ellipse', 'image'].includes(name)) throw new Error(`Unsupported EPS SVG element ${name}.`);
      const penWidth = style.stroke && style.stroke !== 'none' ? svgLength(style['stroke-width'], 1) : 0;
      if (bounds && penWidth > 0 && !groups.has(name)) {
        const [a, b, c, d] = ctx.world;
        const width = penWidth * Math.max(Math.hypot(a, b), Math.hypot(c, d));
        bounds = expand(bounds, width * Math.max(1, svgLength(style['stroke-miterlimit'], 4)) / 2);
      }
      if (bounds && style.filter && style.filter !== 'none') bounds = this.filterBounds(style.filter, bounds, ctx);
      if (bounds && localComposite && !parent.composite) this.patches.push(expand(bounds, 2));
      return bounds;
    } finally {
      this.output.push('grestore');
      this.active.delete(element);
    }
  }
}

function commentRecord(name: string, value: string): string {
  const bytes = Buffer.from(value);
  const rows = bytes.toString('hex').match(/.{1,120}/g) ?? [];
  return [`% Inkstick-${name}-UTF8-Hex: ${bytes.length} bytes`, ...rows.map(row => '% ' + row)].join('\n');
}

/** SVG 2 §12.3. A nested image with captured font declarations still
 * has explicit measured geometry. Keep its text and fonts together at
 * the nested viewport instead of asking a raster image to find a face.
 * https://www.w3.org/TR/SVG2/embedded.html#ImageElement */
function hasMeasuredImageStyles(image: Element): boolean {
  const sheets = Array.from(image.getElementsByTagName('style'), style => style.textContent ?? '');
  if (!sheets.length) return true;
  return sheets.some(css => /@font-face\{font-family:'InkstickFont[0-9a-f]{24}'/.test(css)) &&
    sheets.every(css => !css.replace(/@font-face\s*\{[^{}]*\}/g, '').trim());
}

/** Adobe EPSF 3.0, Tech Note 5002 §§2.1 and 2.6. A single encapsulated
 * page has declared bounds and restores the including page's graphics state.
 * https://printtechnologies.org/standards/files/epsf_spec_v3_0.pdf */
export function svgToEps(svg: string, options: EpsOptions = {}): string {
  const mode = options.text ?? 'outlines';
  if (mode !== 'outlines' && mode !== 'selectable') throw new RangeError('EPS text must be outlines or selectable.');
  const rasterScale = options.rasterScale ?? 2;
  if (!Number.isFinite(rasterScale) || rasterScale <= 0 || rasterScale > 8)
    throw new RangeError('EPS rasterScale must be positive and at most eight.');
  const fonts = mode === 'selectable' ? new EpsFonts() : undefined;
  const viewport = svgEpsViewport(svg);
  const root = readStaticSvg(svg);
  const artwork = readEmbeddedSvgs(root, 'EPS');
  const { fonts: registered, notices } = collectRegisteredSvgFonts([root, ...artwork.values()]);
  // PostScript Language Reference, 3rd ed., §§5.4 and 5.7. Outlines
  // and Type 3 character programs read the same shaped font snapshot.
  // https://www.adobe.com/jp/print/postscript/pdfs/PLRM.pdf
  const writer = new EpsWriter(root, fonts, artwork, registered);
  const { width, height, svgWidth, svgHeight, dpi } = viewport;
  writer.write(root, { width: svgWidth, height: svgHeight, style: {}, world: identity });
  const patches = epsRasterPatches(svg, { width: svgWidth, height: svgHeight }, writer.patches, rasterScale, registered);
  const title = children(root).find(item => item.localName === 'title')?.textContent ?? 'Inkstick diagram';
  const description = children(root).find(item => item.localName === 'desc')?.textContent ?? '';
  const metadata = /inkstick-source|<\?plantuml-src|<!--\s*SRC=\[/.test(svg) ? extractDiagramMetadata(svg) : undefined;
  const artifactNotices = [svgBundledFontNotices(svgHasCjkFontNotice(svg) || cjkFontPaths(svg).length > 0), ...notices];
  if (svgHasEmojiLicense(svg)) artifactNotices.push(emojiArtifactNotice);
  if (svgHasMathLicense(svg)) artifactNotices.push(mathArtifactNotice);
  const scale = 72 / dpi;
  const result = [
    '%!PS-Adobe-3.0 EPSF-3.0', `%%BoundingBox: 0 0 ${Math.ceil(width)} ${Math.ceil(height)}`,
    `%%HiResBoundingBox: 0 0 ${number(width)} ${number(height)}`, '%%Creator: Inkstick',
    '%%LanguageLevel: 3', '%%Pages: 1', '%%DocumentData: Clean7Bit', '%%EndComments',
    commentRecord('Title', title), commentRecord('Description', description),
    commentRecord('Notices', artifactNotices.join('\n\n')),
    ...(metadata ? [commentRecord('Metadata', JSON.stringify(metadata))] : []),
    `% Inkstick-Text: ${mode}`, `% Inkstick-Compositing-Islands: ${patches.length}`,
    '%%BeginProlog', '/inkstickSave save def', '12 dict begin', ...(fonts?.definitions() ?? []), '%%EndProlog',
    '%%Page: 1 1', 'gsave', `0 ${number(height)} translate ${number(scale)} ${number(-scale)} scale`,
    pathCode(rectangle(0, 0, svgWidth, svgHeight)), 'clip newpath', ...writer.output, ...patches, 'grestore', 'end', 'inkstickSave restore', 'showpage', '%%Trailer', '%%EOF', '',
  ].join('\n');
  if (Buffer.byteLength(result) > maxImageBytes) throw new RangeError('EPS output exceeds 128 million bytes. Use page tiles or fewer resources.');
  return result;
}
