import type { Element } from '@xmldom/xmldom';
import { extractDiagramMetadata, maxImageBytes } from '../image-metadata.js';
import { svgBundledFontNotices, svgBundledFonts, svgFontFamily } from './svg-fonts.js';
import { pathBounds, readSvgPath, rectangle, svgShape, unionBoxes, type Segment } from './svg-path.js';
import {
  children, compose, identity, readStaticSvg, svgLength, svgNumbers, svgStyle, svgTransform, svgViewport, translate,
  type Box, type Matrix, type SvgStyle,
} from './svg-scene.js';
import { svgPhysicalViewport } from './svg-viewport.js';
import { EpsFonts } from './eps-fonts.js';
import { EpsGradients, epsColor, type EpsGradient } from './eps-gradients.js';
import { epsRasterPatches, readEmbeddedEpsSvgs } from './eps-raster.js';
import { postscriptNumber as number, postscriptOperands as operands, postscriptPath as pathCode } from './postscript.js';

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
  const { width: svgWidth, height: svgHeight } = svgPhysicalViewport(svg);
  const dpi = Number(svg.match(/<svg\b[^>]*\sdata-export-dpi="([^"]+)"/)?.[1] ?? 96);
  const width = svgWidth * 72 / dpi, height = svgHeight * 72 / dpi;
  if (![dpi, width, height].every(value => Number.isFinite(value) && value > 0) ||
    width > maxEpsPagePoints || height > maxEpsPagePoints)
    throw new RangeError('EPS pages need positive finite dimensions up to 14400 points per side. Use page tiles or reduce the model export scale.');
  return { width, height, svgWidth, svgHeight, dpi, units: 'PostScript points (1/72 inch)' };
}

interface Context {
  width: number;
  height: number;
  style: SvgStyle;
  world: Matrix;
  composite?: boolean;
  instance?: { width: number; height: number };
}
const suppressed = new Set(['defs', 'style', 'metadata', 'title', 'desc', 'script', 'clipPath', 'linearGradient', 'radialGradient']);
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

function needsComposite(style: SvgStyle, hasGeometry: boolean, fill: EpsGradient | undefined, stroke: EpsGradient | undefined): boolean {
  return ['opacity', 'fill-opacity', 'stroke-opacity'].some(key => {
    const value = svgLength(style[key], 1);
    return value > 0 && value < 1;
  }) || (hasGeometry && ((!fill && partialPaint(style.fill, style.color)) || (!stroke && partialPaint(style.stroke, style.color)))) ||
    ['filter', 'mask'].some(key => style[key] !== undefined && style[key] !== 'none');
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
  constructor(
    private readonly root: Element,
    private readonly fontSubsets: EpsFonts | undefined,
    private readonly embeddedSvgs: ReadonlyMap<Element, Element>,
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
    const writer = new EpsWriter(source, this.fontSubsets, this.embeddedSvgs, this.budget);
    writer.write(source, { width, height, style: {}, world: compose(ctx.world, movement) }, depth + 1);
    for (const line of writer.output) this.output.push(line);
    for (const patch of writer.patches) this.patches.push(patch);
  }

  private paint(style: SvgStyle, outline: string, fillGradient?: EpsGradient, strokeGradient?: EpsGradient): void {
    const fillOpacity = svgLength(style['fill-opacity'], 1), strokeOpacity = svgLength(style['stroke-opacity'], 1);
    if ([fillOpacity, strokeOpacity].some(value => value > 0 && value < 1)) throw unsupportedComposition();
    const fill = fillOpacity === 0 ? undefined : fillGradient ? fillGradient.solid : rgb(style.fill ?? 'black', style.color);
    const stroke = strokeOpacity === 0 ? undefined : strokeGradient ? strokeGradient.solid : rgb(style.stroke ?? 'none', style.color);
    const fillShade = fillOpacity === 0 ? undefined : fillGradient?.shading;
    const strokeShade = strokeOpacity === 0 ? undefined : strokeGradient?.shading;
    const width = svgLength(style['stroke-width'], 1);
    if (!fill && !fillShade && ((!stroke && !strokeShade) || width <= 0)) return;
    let fillCode: string | undefined;
    let strokeCode: string | undefined;
    if (fill) fillCode = `${operands(fill)} setrgbcolor ${style['fill-rule'] === 'evenodd' ? 'eofill' : 'fill'}`;
    if (fillShade) fillCode = `${style['fill-rule'] === 'evenodd' ? 'eoclip' : 'clip'} newpath ${concat(fillGradient!.matrix!)} ${fillShade}`;
    if ((stroke || strokeShade) && width > 0) {
      const cap = style['stroke-linecap'] === 'round' ? 1 : style['stroke-linecap'] === 'square' ? 2 : 0;
      const join = style['stroke-linejoin'] === 'round' ? 1 : style['stroke-linejoin'] === 'bevel' ? 2 : 0;
      const miter = Math.max(1, svgLength(style['stroke-miterlimit'], 4));
      const pattern = style['stroke-dasharray'];
      const dash = pattern && pattern !== 'none' ? svgNumbers(pattern) : [];
      if (dash.some(length => length < 0)) throw new Error('EPS stroke dashes must be nonnegative.');
      const spacing = dash.some(length => length > 0) ? operands(dash) : '';
      const pen = `${number(width)} setlinewidth ${cap} setlinecap ${join} setlinejoin ` +
        `${number(miter)} setmiterlimit [${spacing}] ${number(svgLength(style['stroke-dashoffset'], 0))} setdash`;
      strokeCode = strokeShade ? `${pen} strokepath clip newpath ${concat(strokeGradient!.matrix!)} ${strokeShade}`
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
    const font = svgBundledFonts().get(family);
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
      const simpleSvg = reference && !['style', 'tspan', 'filter', 'mask'].some(tag => reference.getElementsByTagName(tag).length);
      const geometric = path && name !== 'image';
      const fill = geometric && this.gradients.read(style.fill, path, ctx) || undefined;
      const stroke = geometric && this.gradients.read(style.stroke, path, ctx) || undefined;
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
  const writer = new EpsWriter(root, fonts, readEmbeddedEpsSvgs(root));
  const { width, height, svgWidth, svgHeight, dpi } = viewport;
  writer.write(root, { width: svgWidth, height: svgHeight, style: {}, world: identity });
  const patches = epsRasterPatches(svg, { width: svgWidth, height: svgHeight }, writer.patches, rasterScale);
  const title = children(root).find(item => item.localName === 'title')?.textContent ?? 'Inkstick diagram';
  const description = children(root).find(item => item.localName === 'desc')?.textContent ?? '';
  const metadata = /inkstick-source|<\?plantuml-src|<!--\s*SRC=\[/.test(svg) ? extractDiagramMetadata(svg) : undefined;
  const scale = 72 / dpi;
  const result = [
    '%!PS-Adobe-3.0 EPSF-3.0', `%%BoundingBox: 0 0 ${Math.ceil(width)} ${Math.ceil(height)}`,
    `%%HiResBoundingBox: 0 0 ${number(width)} ${number(height)}`, '%%Creator: Inkstick',
    '%%LanguageLevel: 3', '%%Pages: 1', '%%DocumentData: Clean7Bit', '%%EndComments',
    commentRecord('Title', title), commentRecord('Description', description), commentRecord('Notices', svgBundledFontNotices()),
    ...(metadata ? [commentRecord('Metadata', JSON.stringify(metadata))] : []),
    `% Inkstick-Text: ${mode}`, `% Inkstick-Compositing-Islands: ${patches.length}`,
    '%%BeginProlog', '/inkstickSave save def', '12 dict begin', ...(fonts?.definitions() ?? []), '%%EndProlog',
    '%%Page: 1 1', 'gsave', `0 ${number(height)} translate ${number(scale)} ${number(-scale)} scale`,
    pathCode(rectangle(0, 0, svgWidth, svgHeight)), 'clip newpath', ...writer.output, ...patches, 'grestore', 'end', 'inkstickSave restore', 'showpage', '%%Trailer', '%%EOF', '',
  ].join('\n');
  if (Buffer.byteLength(result) > maxImageBytes) throw new RangeError('EPS output exceeds 128 million bytes. Use page tiles or fewer resources.');
  return result;
}
