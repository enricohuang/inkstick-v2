import type { Element } from '@xmldom/xmldom';
import { colorHex } from '../colors.js';
import { extractDiagramMetadata, maxImageBytes } from '../image-metadata.js';
import { svgBundledFontNotices, svgBundledFonts, svgFontFamily } from './svg-fonts.js';
import { pathBounds, readSvgPath, rectangle, svgShape, type Segment } from './svg-path.js';
import {
  children, compose, identity, readStaticSvg, svgLength, svgNumbers, svgStyle, svgTransform, svgViewport, translate,
  type Matrix, type SvgStyle,
} from './svg-scene.js';
import { svgPhysicalViewport } from './svg-viewport.js';
import { EpsFonts } from './eps-fonts.js';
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
export interface EpsOptions { text?: 'outlines' | 'selectable' }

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
  instance?: { width: number; height: number };
}
const suppressed = new Set(['defs', 'style', 'metadata', 'title', 'desc', 'script', 'clipPath', 'linearGradient', 'radialGradient']);
const groups = new Set(['svg', 'symbol', 'a', 'g']);

const concat = (matrix: Matrix) => `[${operands(matrix)}] concat`;

function rgb(value: string, current = 'black'): number[] | undefined {
  if (value === 'currentColor') value = current;
  if (value === 'none' || value === 'transparent') return;
  const hex = colorHex(value);
  if (hex) {
    if (hex.length === 9 && hex.slice(7).toLowerCase() !== 'ff') throw unsupportedComposition();
    return [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  }
  if (value.startsWith('url(')) throw unsupportedComposition();
  const components = /^rgb\(\s*([^()]+)\s*\)$/.exec(value)?.[1]?.split(/[\s,]+/)
    .map(component => component.endsWith('%') ? Number(component.slice(0, -1)) / 100 : Number(component) / 255);
  if (components?.length === 3 && components.every(component => Number.isFinite(component) && component >= 0 && component <= 1))
    return components;
  throw new Error(`EPS paints need a static SVG color: ${value}`);
}

function unsupportedComposition(): Error {
  return new Error('This EPS transport needs opaque vector paint. Use SVG or PNG for compositing.');
}

class EpsWriter {
  readonly output: string[] = [];
  private readonly ids = new Map<string, Element>();
  private readonly active = new Set<Element>();
  private visits = 0;

  constructor(private readonly root: Element, private readonly fontSubsets?: EpsFonts) {
    for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
      if (element.hasAttribute('id')) this.ids.set(element.getAttribute('id')!, element);
      if (element.localName === 'style' && (element.textContent ?? '').replace(/@font-face\s*\{[^{}]*\}/g, '').trim())
        throw new Error('EPS styles need explicit SVG attributes and static font resources.');
    }
  }

  private clip(local: Segment[] | undefined, ctx: Context): void {
    const value = ctx.style['clip-path'];
    if (!value || value === 'none') return;
    const id = /^url\(\s*["']?#([^\s)'" ]+)["']?\s*\)$/.exec(value)?.[1];
    const clip = id && this.ids.get(id);
    if (!clip || clip.localName !== 'clipPath') throw new Error('EPS clip-path must reference a local clipPath.');
    // CSS Masking Level 1 §6.1. Object units map into the owning shape's
    // unpainted bounds. Stroke and already active clipping cannot change them.
    // https://www.w3.org/TR/css-masking-1/#ClipPathElement
    const matrix = svgTransform(clip.getAttribute('transform') ?? '');
    const objectUnits = clip.getAttribute('clipPathUnits') === 'objectBoundingBox';
    const candidates = children(clip).filter(child => !suppressed.has(child.localName ?? ''));
    if (candidates.length > 1 || clip.hasAttribute('clip-path')) throw unsupportedComposition();
    const [shape] = candidates;
    if (!shape) { this.output.push('newpath clip newpath'); return; }
    const clipStyle = svgStyle(shape, svgStyle(clip, {}));
    if (clipStyle['clip-path']) throw unsupportedComposition();
    if (clipStyle.display === 'none' || clipStyle.visibility === 'hidden') { this.output.push('newpath clip newpath'); return; }
    let coordinates = matrix;
    if (objectUnits) {
      const box = local && pathBounds(local);
      if (!box) throw new Error('EPS object-bounding clips need explicit SVG shape geometry.');
      coordinates = compose(matrix, [box.width, 0, 0, box.height, box.x, box.y]);
    }
    const path = svgShape(shape, objectUnits ? { width: 1, height: 1 } : ctx);
    if (!path) throw unsupportedComposition();
    this.output.push(pathCode(path, compose(coordinates, svgTransform(shape.getAttribute('transform') ?? ''))),
      clipStyle['clip-rule'] === 'evenodd' ? 'eoclip newpath' : 'clip newpath');
  }

  private paint(style: SvgStyle, outline: string): void {
    const fillOpacity = svgLength(style['fill-opacity'], 1), strokeOpacity = svgLength(style['stroke-opacity'], 1);
    if ([fillOpacity, strokeOpacity].some(value => value > 0 && value < 1)) throw unsupportedComposition();
    const fill = fillOpacity === 0 ? undefined : rgb(style.fill ?? 'black', style.color);
    const stroke = strokeOpacity === 0 ? undefined : rgb(style.stroke ?? 'none', style.color);
    const width = svgLength(style['stroke-width'], 1);
    if (!fill && (!stroke || width <= 0)) return;
    let fillCode: string | undefined;
    let strokeCode: string | undefined;
    if (fill) fillCode = `${operands(fill)} setrgbcolor ${style['fill-rule'] === 'evenodd' ? 'eofill' : 'fill'}`;
    if (stroke && width > 0) {
      const cap = style['stroke-linecap'] === 'round' ? 1 : style['stroke-linecap'] === 'square' ? 2 : 0;
      const join = style['stroke-linejoin'] === 'round' ? 1 : style['stroke-linejoin'] === 'bevel' ? 2 : 0;
      const miter = Math.max(1, svgLength(style['stroke-miterlimit'], 4));
      const pattern = style['stroke-dasharray'];
      const dash = pattern && pattern !== 'none' ? svgNumbers(pattern) : [];
      if (dash.some(length => length < 0)) throw new Error('EPS stroke dashes must be nonnegative.');
      const spacing = dash.some(length => length > 0) ? operands(dash) : '';
      strokeCode = `${operands(stroke)} setrgbcolor ${number(width)} setlinewidth ${cap} setlinecap ${join} setlinejoin ` +
        `${number(miter)} setmiterlimit [${spacing}] ${number(svgLength(style['stroke-dashoffset'], 0))} setdash stroke`;
    }
    const order = style['paint-order']?.trimStart().startsWith('stroke') ? [strokeCode, fillCode] : [fillCode, strokeCode];
    this.output.push(outline);
    const actual = order.filter((draw): draw is string => draw !== undefined);
    if (actual.length === 2) this.output.push('gsave', actual[0]!, 'grestore');
    this.output.push(actual.at(-1)!);
  }

  private text(element: Element, { style }: Context): void {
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
  }

  write(element: Element, parent: Context, depth = 0, fromUse = false): void {
    if (++this.visits > 800_000 || depth > 128) throw new RangeError('EPS scene exceeds the 800000-visit/128-level resource budget.');
    if (this.active.has(element)) throw new Error('EPS SVG contains a cyclic local reference.');
    const name = element.localName ?? '';
    if (suppressed.has(name) || (name === 'symbol' && !fromUse)) return;
    const style = svgStyle(element, parent.style);
    const opacity = svgLength(style.opacity, 1);
    if (style.display === 'none' || opacity === 0 || (style.visibility === 'hidden' && !groups.has(name))) return;
    if (opacity < 1 || (style.filter && style.filter !== 'none') || (style.mask && style.mask !== 'none')) throw unsupportedComposition();
    const transform = svgTransform(element.getAttribute('transform') ?? '');
    if (Math.abs(transform[0] * transform[3] - transform[1] * transform[2]) < 1e-14) return;
    this.active.add(element);
    this.output.push('gsave');
    if (transform !== identity) this.output.push(concat(transform));
    try {
      let ctx: Context = { ...parent, style };
      if (name === 'svg' || name === 'symbol') {
        const width = element === this.root ? parent.width : parent.instance?.width ?? svgLength(style.width, parent.width, parent.width);
        const height = element === this.root ? parent.height : parent.instance?.height ?? svgLength(style.height, parent.height, parent.height);
        if (width <= 0 || height <= 0) return;
        const x = svgLength(style.x, 0, parent.width), y = svgLength(style.y, 0, parent.height);
        if (element !== this.root && style.overflow !== 'visible')
          this.output.push(pathCode(rectangle(x, y, width, height)), 'clip newpath');
        const view = svgViewport(element, width, height);
        this.output.push(concat(compose(translate(x, y), view.matrix)));
        ctx = { style, width: view.width, height: view.height };
      }
      const path = svgShape(element, ctx);
      this.clip(path, ctx);
      if (name === 'use') {
        const href = element.getAttribute('href') || element.getAttribute('xlink:href') || '';
        const resource = href.startsWith('#') && this.ids.get(href.slice(1));
        if (!resource) throw new Error('EPS use references must resolve inside the SVG.');
        const instance = resource.localName === 'symbol' || resource.localName === 'svg' ? {
          width: svgLength(style.width, ctx.width, ctx.width), height: svgLength(style.height, ctx.height, ctx.height),
        } : undefined;
        this.output.push(concat(translate(svgLength(style.x, 0, ctx.width), svgLength(style.y, 0, ctx.height))));
        this.write(resource, { ...ctx, instance }, depth + 1, true);
      } else if (groups.has(name)) {
        for (const child of children(element)) this.write(child, ctx, depth + 1);
      } else if (name === 'text') this.text(element, ctx);
      else if (name === 'image') throw unsupportedComposition();
      else if (path?.length) this.paint(style, pathCode(path));
      else if (!path && !['rect', 'circle', 'ellipse'].includes(name)) throw new Error(`Unsupported EPS SVG element ${name}.`);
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
  const fonts = mode === 'selectable' ? new EpsFonts() : undefined;
  const viewport = svgEpsViewport(svg);
  const root = readStaticSvg(svg);
  const writer = new EpsWriter(root, fonts);
  const { width, height, svgWidth, svgHeight, dpi } = viewport;
  writer.write(root, { width: svgWidth, height: svgHeight, style: {} });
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
    `% Inkstick-Text: ${mode}`, '% Inkstick-Compositing-Islands: 0',
    '%%BeginProlog', '/inkstickSave save def', '12 dict begin', ...(fonts?.definitions() ?? []), '%%EndProlog',
    '%%Page: 1 1', 'gsave', `0 ${number(height)} translate ${number(scale)} ${number(-scale)} scale`,
    pathCode(rectangle(0, 0, svgWidth, svgHeight)), 'clip newpath', ...writer.output, 'grestore', 'end', 'inkstickSave restore', 'showpage', '%%Trailer', '%%EOF', '',
  ].join('\n');
  if (Buffer.byteLength(result) > maxImageBytes) throw new RangeError('EPS output exceeds 128 million bytes. Use page tiles or fewer resources.');
  return result;
}
