import type { ShadowSilhouette } from './compact-shadow.js';
import { cornerBoxPath, type BoxCorners, type CornerBox } from './corners.js';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import type { Drawable, Options } from 'roughjs/bin/core.js';
import type { RoughGenerator } from 'roughjs/bin/generator.js';
import type { PrimitiveGeometry, RenderingBackend } from './backend.js';
import { filletPath } from './route-fillets.js';
import { gradientBounds, svgBackgroundPaint, type GradientBounds } from './svg-background-paint.js';
import { pageBorderDash, type PageBorderLayout } from './page-border.js';
import { documentFramePaint, documentPaletteStroke, type FrameSwatch } from './document-frame.js';
import { documentPattern } from './document-pattern.js';
import { baseAppearance } from './base-appearance.js';
import type { ArrowHeadColor, BackgroundPaint, FrameStyle, Hyperlink, HyperlinkOptions, LinearGradient, PageBorder, TextColor, TextFormat, TextStyle } from '../model.js';
import type { RichStyle } from '../rich-text.js';
import { escapeXml, FONT_SIZE, textMetricsFor, type TextMetrics } from './text.js';
import { cjkFontNotice } from './cjk-fonts.js';
import { styledCaption } from './rich-layout.js';
import { richSvg, textHaloAttributes } from './rich-svg.js';
import { resolveTextColor } from './text-color.js';
import { linkOwnedSvg } from './owned-svg-link.js';
import { resolveHyperlinkTarget } from '../hyperlinks.js';
import { colorHex } from '../colors.js';
import { bitmapSpriteDefinition } from './bitmap-sprite.js';
import { svgSpriteDefinition } from './svg-sprite.js';
import { inlineImageUri } from './inline-image.js';
import { emojiArtifactNotice } from '../emoji-license.js';
import { mathArtifactNotice } from '../math-license.js';
import { paintEmoji } from '../emoji-paint.js';
import { extendedArrowHead, isExtendedArrowMarker, type ExtendedArrowHead, type ExtendedArrowMarker } from './extended-arrow-heads.js';

const svgNotice = (attribute: string, text: string) => `<metadata ${attribute}="true">${escapeXml(text)}</metadata>\n`;

export interface Point { x: number; y: number; }
export interface CylinderBounds extends Point {
  width: number;
  height: number;
  axis: 'horizontal' | 'vertical';
  cap: number;
}
type LinkArea = Point & { width: number; height: number };
export type Marker = 'none' | 'triangle' | 'triangle-filled' | 'triangle-notched' | 'open' | 'diamond' | 'diamond-filled' |
  'arrow-filled' | 'arrow-notched' | 'non-navigable' | 'triangle-dots' | ExtendedArrowMarker;
export type ArrowMarker = Marker | { marker: Marker; half: 'top' | 'bottom' };
type ArrowPaint = PageBorder & { headColor?: ArrowHeadColor; headGradient?: LinearGradient | null };
type ArrowHeadGeometry = { side: 'source' | 'target'; marker: Marker } & (
  { head: ExtendedArrowHead } | { vertices: Point[]; stem?: Point[]; dots?: Point[]; scale: number }
);

const rough = createRequire(import.meta.url)('roughjs') as { generator(): RoughGenerator };
export const defaultPageBackground = baseAppearance('paper').background;
export const defaultNodeBackground = '#fffcf3';

function seedHash(key: string, initial: number): number {
  let hash = initial;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return (hash >>> 0) % 2147483646 + 1;
}

/** Geometry consumed by both the vector renderer and terminal cell surface. */
export type DrawingSurface = Omit<Canvas, 'svg'>;
export interface TextPaint {
  color: TextColor;
  background?: BackgroundPaint;
  contrastBackground?: TextStyle['contrastBackground'];
}

export interface ScopedLinkPaint {
  color?: TextColor;
  underline?: HyperlinkOptions['underline'];
  dash?: TextStyle['hyperlinkDash'];
  styledDocumentCaption?: boolean;
  background?: BackgroundPaint;
}

export class Canvas {
  private readonly generator = rough.generator();
  private readonly parts: string[] = [];
  private readonly paintDefinitions = new Set<string>();
  private readonly graphicDefinitions = new Map<string, string>();
  private emojiUsed = false;
  private mathUsed = false;
  private readonly usedFaces = new Map<string, TextMetrics>();
  private readonly fontNotices = new Map<string, { source?: string; notices: Set<string> }>();
  private readonly childNotices = new Set<string>();
  private linkSurface?: BackgroundPaint;

  constructor(
    private readonly backend: RenderingBackend, private readonly seed: number, private readonly pageBackground?: BackgroundPaint,
    private readonly linkOptions?: HyperlinkOptions,
  ) {}

  private fallbackNodePaint(): BackgroundPaint {
    const { appearance } = this.backend;
    if (appearance?.neutralSurface) return appearance.neutralSurface;
    return appearance?.contrastingInk ? this.pageBackground ?? appearance.background : defaultNodeBackground;
  }

  private markerBackground(): BackgroundPaint {
    return this.backend.appearance ? this.pageBackground ?? this.backend.appearance.background : defaultPageBackground;
  }

  private options(key: string, geometry: PrimitiveGeometry, paint: Options = {}): Options {
    return this.backend.roughOptions({
      seed: seedHash(key, this.seed),
      stroke: this.backend.ink,
      strokeWidth: this.backend.strokeWidth,
      // Sketch strokes must meet the exact attachment point at both ends.
      preserveVertices: true,
      ...paint,
      ...(paint.roughness === undefined && this.backend.appearance && { roughness: this.backend.appearance.roughness }),
    }, geometry);
  }

  private draw(drawable: Drawable): void {
    for (const path of this.generator.toPaths(drawable)) {
      const dash = path.stroke !== 'none' ? drawable.options.strokeLineDash : undefined;
      const stroke = dash?.length ? ` stroke-dasharray="${dash.join(' ')}"` : '';
      this.parts.push(`<path d="${path.d}" stroke="${path.stroke}" stroke-width="${path.strokeWidth}" fill="${path.fill}"${stroke} stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }

  /** SVG 2 §14.3. The closed face limits a deterministic dot tile.
   * Rough.js places its dot fill with global randomness, so it cannot
   * supply the seeded pattern for these outlines.
   * https://www.w3.org/TR/SVG2/pservers.html#Patterns */
  private drawDottedFill(drawing: Drawable, key: string, ink: string, width: number, origin: Point): void {
    const base = { ...drawing, sets: drawing.sets.filter(set => set.type === 'fillPath') };
    this.draw(base);
    const aperture = this.generator.toPaths(base)[0];
    if (aperture) this.parts.push(`<path d="${aperture.d}" fill="${this.dottedFill(key, ink, width, origin)}"/>`);
    this.draw({ ...drawing, sets: drawing.sets.filter(set => set.type !== 'fillPath') });
  }

  private dottedFill(key: string, ink: string, width: number, origin: Point): string {
    const dots = documentPattern('dots', seedHash(key + ':pattern', this.seed), ink, width, origin.x, origin.y);
    this.paintDefinitions.add(dots.definition);
    return dots.fill;
  }

  group(attributes: string, draw: () => void, link?: Hyperlink, area?: LinkArea): void {
    this.parts.push(`<g ${attributes}>`);
    this.link(link, draw, area);
    this.parts.push('</g>');
  }

  /** CSS Masking Level 1 §§5 and 6.1 apply a local clip to its
   * child's paint. Use the same measured outline as the visible box.
   * https://www.w3.org/TR/css-masking-1/#elementdef-clippath */
  clipBox(box: CornerBox, corners: BoxCorners, draw: () => void): void {
    if (!corners.radius && !corners.cut) {
      draw();
      return;
    }
    const path = cornerBoxPath(box, corners);
    const id = 'box-clip-' + createHash('sha256').update(path).digest('hex').slice(0, 20);
    this.paintDefinitions.add(`<clipPath id="${id}"><path d="${path}"/></clipPath>`);
    this.group(`clip-path="url(#${id})"`, draw);
  }

  translate(x: number, y: number, draw: () => void): void {
    this.group(`transform="translate(${x} ${y})"`, draw);
  }

  withLinkSurface(surface: BackgroundPaint | undefined, draw: () => void): void {
    const previous = this.linkSurface;
    this.linkSurface = surface;
    try {
      draw();
    } finally {
      this.linkSurface = previous;
    }
  }

  link(link: Hyperlink | undefined, draw: () => void, area?: LinkArea): void {
    const href = link && resolveHyperlinkTarget(link, this.linkOptions?.topUrl);
    const tooltip = link?.tooltip ?? href;
    if (!href && tooltip === undefined) { draw(); return; }
    const start = this.parts.length;
    if (area) this.parts.push(`<rect x="${area.x}" y="${area.y}" width="${area.width}" height="${area.height}" fill="transparent" pointer-events="all" data-link-hit-area="true"/>`);
    draw();
    this.parts.push(linkOwnedSvg(this.parts.splice(start).join(''), { href, tooltip }, this.linkOptions?.target));
  }

  rectangle(x: number, y: number, width: number, height: number, key: string, dashed = false,
    paint?: FrameStyle, colors?: FrameSwatch, corners?: BoxCorners): void {
    const appearance = this.backend.appearance;
    if (corners?.radius || corners?.cut) {
      const style: FrameStyle = appearance && colors ? { fill: appearance.patterned ? 'hachure' : 'solid', ...paint }
        : paint ? { color: this.backend.ink, ...paint }
        : { color: this.backend.ink, background: this.fallbackNodePaint(), fill: 'solid' };
      this.styledPath(cornerBoxPath({ x, y, width, height }, corners),
        { type: 'rectangle', width, height, rounded: Boolean(corners.radius) }, `${key}:box`, style, { x, y }, colors);
      return;
    }
    if (appearance && colors) {
      const style: FrameStyle = { fill: appearance.patterned ? 'hachure' : 'solid', ...paint };
      this.frameAt(x, y, width, height, `${key}:box`, style, false, true, colors);
      return;
    }
    if (paint) {
      this.frameAt(x, y, width, height, `${key}:box`, { color: this.backend.ink, ...paint }, false);
      return;
    }
    const style: Options = {
      fill: this.paint(this.fallbackNodePaint()), fillStyle: 'solid',
      ...(dashed && { strokeLineDash: [6, 5], disableMultiStroke: true }),
    };
    this.draw(this.generator.rectangle(x, y, width, height, this.options(`${key}:box`, { type: 'rectangle', width, height }, style)));
  }

  pageOutline(border: PageBorderLayout, _sheetWidth: number, _sheetHeight: number): void {
    const { x, y, width, height, style } = border;
    const dash = pageBorderDash(style);
    const options = this.options('document:page-border', { type: 'rectangle', width, height }, {
      stroke: this.paint(style.strokeGradient ?? style.color), roughness: style.roughness, strokeWidth: style.width, strokeLineDash: dash,
      disableMultiStroke: Boolean(dash),
    });
    // Explicit widths define the inset. Restore them after backend
    // roughness and default dash adjustments so the painted edge fits.
    const outline = this.generator.rectangle(x, y, width, height, {
      ...options, strokeWidth: style.width, ...(style.dash && { strokeLineDash: dash }),
    });
    this.group('data-page-border="true"', () => this.draw(outline));
  }

  /** SVG 2 §§13.4–13.5 keep fill and perimeter paint independent.
   * Reserve the text aperture once, then paint its underlay and outline.
   * https://www.w3.org/TR/SVG2/painting.html#StrokeProperties */
  documentFrame(x: number, y: number, width: number, height: number, role: string, style: FrameStyle = {}): void {
    this.frameAt(x, y, width, height, `document:${role}`, style, role === 'legend');
  }

  frameFill(x: number, y: number, width: number, height: number, key: string, style: FrameStyle): void {
    this.frameAt(x, y, width, height, key, { color: this.backend.ink, ...style }, false, false);
  }

  private frameAt(
    x: number, y: number, width: number, height: number, key: string, style: FrameStyle, legend: boolean, outline = true,
    colors?: FrameSwatch,
  ): void {
    const geometry = { type: 'rectangle' as const, width, height };
    const { stroke, fill, hatch } = documentFramePaint(style, legend, this.backend.id, colors);
    if (fill !== undefined) {
      this.draw(this.generator.rectangle(x, y, width, height, this.options(key + ':fill', geometry, {
        fill: this.paint(fill), fillStyle: 'solid', roughness: 0, stroke: 'none', strokeWidth: 0,
      })));
    }
    const dash = pageBorderDash(style);
    const pen = this.options(key, geometry, {
      stroke: stroke === undefined ? 'none' : this.paint(stroke), roughness: style.roughness ?? this.backend.appearance?.roughness ?? 1,
      strokeWidth: style.width === 0 ? this.backend.strokeWidth : style.width ?? (style.line === 'bold' ? 4 : this.backend.strokeWidth),
      strokeLineDash: dash,
    });
    const resolvedDash = style.dash === undefined ? pen.strokeLineDash : dash;
    if (hatch) {
      // The stroke styling of a hatch ink path follows the same
      // dash convention as the perimeter. Dot geometry stays literal.
      const pattern = documentPattern(hatch.kind, seedHash(key, this.seed), hatch.ink, hatch.width, x, y, resolvedDash);
      this.paintDefinitions.add(pattern.definition);
      this.parts.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${pattern.fill}"/>`);
    }
    if (!outline || stroke === undefined) return;
    this.draw(this.generator.rectangle(x, y, width, height, {
      ...pen, ...(style.width !== undefined && { strokeWidth: style.width }), strokeLineDash: resolvedDash,
    }));
  }

  private paint(value: BackgroundPaint, bounds?: GradientBounds): string {
    const paint = svgBackgroundPaint(value, bounds);
    if (paint.definition) this.paintDefinitions.add(paint.definition);
    return paint.fill;
  }

  symbolShadow({ box, distance, fill, strokeWidth, radius, innerDisc, outline }: ShadowSilhouette): void {
    const { x, y, width, height } = box;
    const cx = x + width / 2, cy = y + height / 2;
    const stroke = strokeWidth === 0 ? 'none' : '#000000';
    const paint = ` fill="${fill ? '#000000' : 'none'}" stroke="${stroke}" stroke-width="${strokeWidth ?? this.backend.strokeWidth}"`;
    const body = outline ? `<path d="${outline}"${paint} stroke-linejoin="round"/>` : radius === undefined
      ? `<ellipse cx="${cx}" cy="${cy}" rx="${width / 2}" ry="${height / 2}"${paint}/>`
      : `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}"${paint}/>`;
    const disc = innerDisc
      ? `<ellipse cx="${cx}" cy="${cy}" rx="${(width - 11) / 2}" ry="${(height - 11) / 2}" fill="#000000"/>` : '';
    this.parts.push(`<g data-shadow="true" data-shadow-distance="${distance}" transform="translate(${distance} ${distance})" opacity="0.18" pointer-events="none" aria-hidden="true">${body}${disc}</g>`);
  }

  inkRectangle(
    x: number, y: number, width: number, height: number, radius: number,
    appearance?: { key: string; style: FrameStyle },
  ): void {
    if (appearance) {
      const { key, style } = appearance;
      this.roundedRectangle(x, y, width, height, radius, key,
        { ...style, background: style.background ?? style.color ?? this.backend.ink }, true);
      return;
    }
    this.parts.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${this.backend.ink}"/>`);
  }

  ellipse(
    center: Point, width: number, height: number, key: string, solidInk = false,
    paint: {
      fill?: BackgroundPaint | 'none'; stroke?: BackgroundPaint; roughness?: number;
      fillStyle?: FrameStyle['fill']; outline?: PageBorder;
    } = {},
    bounds?: GradientBounds,
  ): void {
    const background = paint.fillStyle === 'none' ? undefined : paint.fill ?? (solidInk ? this.backend.ink : this.fallbackNodePaint());
    const { outline } = paint;
    const stroke = outline?.strokeGradient ?? outline?.color ?? paint.stroke;
    const roughness = outline?.roughness ?? paint.roughness;
    const dash = outline && pageBorderDash(outline);
    const strokeWidth = outline?.width ?? (outline?.line === 'bold' ? 4 : undefined);
    const options = this.options(key, { type: 'ellipse', width, height }, {
      fill: background === undefined || background === 'none' ? background : this.paint(background, bounds),
      fillStyle: 'solid',
      ...(strokeWidth === 0 ? { stroke: 'none' } : stroke !== undefined && { stroke: this.paint(stroke, bounds) }),
      ...(roughness !== undefined && { roughness }),
      ...(dash && { strokeLineDash: dash, disableMultiStroke: true }),
      ...(strokeWidth !== undefined && { strokeWidth }),
    });
    // SVG 2 §§13.5.3 and 13.5.6 define both in drawing units. Preserve
    // explicit values after the backend sets the default ellipse pen.
    // https://www.w3.org/TR/SVG2/painting.html#StrokeProperties
    if (outline?.dash) options.strokeLineDash = dash;
    if (strokeWidth !== undefined) options.strokeWidth = strokeWidth;
    const drawing = this.generator.ellipse(center.x, center.y, width, height, options);
    const pattern = paint.fillStyle;
    if (!pattern || pattern === 'solid' || pattern === 'none' || background === undefined || background === 'none') {
      this.draw(drawing);
      return;
    }
    // SVG 2 §§13.4–13.5 and 14.3. Reuse the ball aperture for the
    // seeded pattern, between the base fill and the outline.
    // https://www.w3.org/TR/SVG2/pservers.html#Patterns
    const ink = typeof stroke === 'string' ? this.paint(stroke) : this.backend.ink;
    const { hatch } = documentFramePaint({ color: ink, background, fill: pattern }, false, this.backend.id);
    if (pattern === 'dots') {
      this.drawDottedFill(drawing, key, hatch!.ink, hatch!.width, { x: center.x - width / 2, y: center.y - height / 2 });
      return;
    }
    this.draw({ ...drawing, sets: drawing.sets.filter(set => set.type === 'fillPath') });
    this.draw(this.generator.ellipse(center.x, center.y, width, height, {
      ...options, stroke: 'none', fill: hatch!.ink, fillStyle: pattern,
      fillWeight: hatch!.width, seed: seedHash(key + ':pattern', this.seed),
    }));
    this.draw({ ...drawing, sets: drawing.sets.filter(set => set.type !== 'fillPath') });
  }

  cross({ x, y }: Point, key: string, paint: Pick<PageBorder, 'color' | 'strokeGradient' | 'roughness'> = {}): void {
    const pen = { ...paint, width: 2 };
    this.line([{ x: x - 8, y: y - 8 }, { x: x + 8, y: y + 8 }], key + ':down', false, pen);
    this.line([{ x: x - 8, y: y + 8 }, { x: x + 8, y: y - 8 }], key + ':up', false, pen);
  }

  associationCross(
    _tip: Point, [a, b, c, d]: readonly [Point, Point, Point, Point], key: string, pen?: PageBorder,
  ): void {
    this.line([a, b], key + ':cross-a', false, pen);
    this.line([c, d], key + ':cross-b', false, pen);
  }

  roundedRectangle(
    x: number, y: number, width: number, height: number, radius: number, key: string, style?: FrameStyle,
    nodeSurface = false,
  ): void {
    const right = x + width, bottom = y + height;
    const corner = `A ${radius} ${radius} 0 0 1`;
    const path = `M ${x + radius} ${y} H ${right - radius} ${corner} ${right} ${y + radius} ` +
      `V ${bottom - radius} ${corner} ${right - radius} ${bottom} H ${x + radius} ` +
      `${corner} ${x} ${bottom - radius} V ${y + radius} ${corner} ${x + radius} ${y} Z`;
    const geometry = { type: 'rectangle', width, height, rounded: true } as const;
    if (style) {
      const paint = nodeSurface ? { background: this.fallbackNodePaint(), color: this.backend.ink, ...style,
        width: style.width ?? (style.line === 'bold' ? 4 : undefined) } : style;
      this.styledPath(path, geometry, key, paint, { x, y });
      return;
    }
    const paint = this.options(key, geometry, { fill: this.paint(this.fallbackNodePaint()), fillStyle: 'solid' });
    this.draw(this.generator.path(path, paint));
  }

  cylinder({ x, y, width, height, axis, cap }: CylinderBounds, key: string, style: FrameStyle): void {
    const vertical = axis === 'vertical';
    const radiusX = (vertical ? width : cap) / 2;
    const radiusY = (vertical ? cap : height) / 2;
    const front = { x: vertical ? x + radiusX : x + width - radiusX, y: y + radiusY };
    const sweep = `A ${radiusX} ${radiusY} 0 0 1`;
    // The two halves close around the box. The front ellipse defines
    // the exposed cap over the closed body.
    const body = vertical
      ? `M ${x} ${front.y} ${sweep} ${x + width} ${front.y} V ${y + height - radiusY} ` +
        `${sweep} ${x} ${y + height - radiusY} Z`
      : `M ${x + radiusX} ${y} H ${front.x} ${sweep} ${front.x} ${y + height} ` +
        `H ${x + radiusX} ${sweep} ${x + radiusX} ${y} Z`;
    const left = `${front.x - radiusX} ${front.y}`, right = `${front.x + radiusX} ${front.y}`;
    this.styledPath(body, { type: 'path', width, height }, `${key}:body`, style, { x, y });
    this.styledPath(`M ${left} ${sweep} ${right} ${sweep} ${left} Z`,
      { type: 'ellipse', width: radiusX * 2, height: radiusY * 2 }, `${key}:cap`, style,
      { x: front.x - radiusX, y: front.y - radiusY });
  }

  private styledPath(path: string, geometry: PrimitiveGeometry, key: string, style: FrameStyle, origin: Point,
    colors?: FrameSwatch): void {
    const paint = style.fill === 'dots' ? { color: this.backend.ink, ...style } : style;
    const { stroke, fill, hatch } = documentFramePaint(paint, false, this.backend.id, colors);
    if (fill !== undefined) {
      this.draw(this.generator.path(path, this.options(key + ':fill', geometry, {
        fill: this.paint(fill), fillStyle: 'solid', roughness: 0, stroke: 'none', strokeWidth: 0,
      })));
    }
    if (hatch?.kind === 'dots') {
      this.parts.push(`<path d="${path}" fill="${this.dottedFill(key, hatch.ink, hatch.width, origin)}"/>`);
    } else if (hatch) {
      this.draw(this.generator.path(path, this.options(key + ':pattern', geometry, {
        fill: hatch.ink, fillStyle: hatch.kind, fillWeight: hatch.width, hachureGap: 8,
        stroke: 'none', strokeWidth: 0,
      })));
    }
    if (stroke === undefined) return;
    const dash = pageBorderDash(style);
    const outline = this.options(key, geometry, {
      stroke: this.paint(stroke), strokeLineDash: dash, disableMultiStroke: Boolean(dash),
      ...(style.roughness !== undefined && { roughness: style.roughness }),
      ...(style.width !== undefined && { strokeWidth: style.width }),
    });
    // Match the straight and elliptical pen after backend defaults.
    if (style.width !== undefined) outline.strokeWidth = style.width;
    if (style.dash) outline.strokeLineDash = dash;
    this.draw(this.generator.path(path, outline));
  }

  arc(from: Point, to: Point, radius: number, key: string, paint: Pick<PageBorder, 'color' | 'roughness'> = {}): void {
    const path = `M ${from.x} ${from.y} A ${radius} ${radius} 0 0 1 ${to.x} ${to.y}`;
    this.draw(this.generator.path(path, this.options(key, { type: 'path', width: radius * 2, height: radius * 2 }, {
      ...(paint.color !== undefined && { stroke: this.paint(paint.color) }),
      ...(paint.roughness !== undefined && { roughness: paint.roughness }),
    })));
  }

  outline(points: Point[], key: string, solidInk = false, style?: FrameStyle, bounds?: GradientBounds): void {
    const vertices = points.map(({ x, y }): [number, number] => [x, y]);
    const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y));
    const width = Math.max(...points.map(p => p.x)) - x;
    const height = Math.max(...points.map(p => p.y)) - y;
    const fill = style?.fill === 'none' ? 'none' : style?.background !== undefined ? this.paint(style.background, bounds) : solidInk ? this.backend.ink : this.paint(this.fallbackNodePaint(), bounds);
    const stroke = style?.strokeGradient ?? style?.color;
    const dash = style && pageBorderDash(style);
    const dottedFill = style?.fill === 'dots';
    const options = this.options(key, { type: 'polygon', width, height }, {
      fill, fillStyle: style?.fill && style.fill !== 'none' && !dottedFill ? style.fill : 'solid',
      ...(stroke !== undefined && { stroke: this.paint(stroke, bounds) }),
      ...(style?.width !== undefined && { strokeWidth: style.width }),
      ...(style?.roughness !== undefined && { roughness: style.roughness }),
      ...(dash && { strokeLineDash: dash, disableMultiStroke: true }),
    });
    if (style?.dash) options.strokeLineDash = dash;
    const drawing = this.generator.polygon(vertices, options);
    if (dottedFill) {
      const { hatch } = documentFramePaint({ ...style, color: style.color ?? this.backend.ink }, false, this.backend.id);
      this.drawDottedFill(drawing, key, hatch!.ink, hatch!.width, { x, y });
    } else this.draw(drawing);
  }

  tabbedFrame(x: number, y: number, width: number, height: number, tab: number, key: string): void {
    const path = `M ${x} ${y + 18} V ${y} H ${x + tab} L ${x + tab + 10} ${y + 18} H ${x + width} V ${y + height} H ${x} Z`;
    const geometry = { type: 'path' as const, width, height };
    this.draw(this.generator.path(path, this.options(key, geometry, { fill: this.paint(this.fallbackNodePaint()), fillStyle: 'solid' })));
    this.line([{ x, y: y + 18 }, { x: x + width, y: y + 18 }], `${key}:tab`);
  }

  line(points: Point[], key: string, dashed = false, style?: PageBorder, radii?: readonly number[]): void {
    const vertices = points.map(({ x, y }): [number, number] => [x, y]);
    const xs = points.map(point => point.x);
    const ys = points.map(point => point.y);
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    const lineDash = style?.dash !== undefined || style?.line !== undefined ? pageBorderDash(style) : (dashed ? [6, 5] : undefined);
    const stroke = style?.strokeGradient ?? style?.color;
    const draw = this.options(key, { type: 'line', width, height }, {
      ...(lineDash && { strokeLineDash: lineDash, disableMultiStroke: true }),
      // Keep the route for interchange while a zero SVG pen adds no ink.
      ...(style?.width === 0 ? { stroke: 'none' } :
        stroke !== undefined && { stroke: this.paint(stroke, typeof stroke === 'string' ? undefined : gradientBounds(points)) }),
      ...(style?.roughness !== undefined && { roughness: style.roughness }),
      ...(style?.width !== undefined && { strokeWidth: style.width }),
    });
    if (style?.dash) draw.strokeLineDash = lineDash;
    // The backend can adjust the default pen for dashed lines. Keep an
    // explicit width in drawing units, as for the document outline.
    if (style?.width !== undefined) draw.strokeWidth = style.width;
    const path = radii && filletPath(points, radii);
    this.draw(path ? this.generator.path(path, draw) : this.generator.linearPath(vertices, draw));
  }

  private drawExtendedArrowHead(
    head: ExtendedArrowHead, key: string, pen: Pick<PageBorder, 'strokeGradient' | 'roughness'> & { color: string },
  ): void {
    const ink = pen.strokeGradient ?? pen.color;
    for (const [index, part] of head.parts.entries()) {
      const partKey = key + ':part:' + index;
      if (part.kind === 'circle') {
        const radius = part.diameter / 2;
        const { x, y } = part.center;
        const bounds = { x: x - radius, y: y - radius, width: part.diameter, height: part.diameter };
        this.ellipse(part.center, part.diameter, part.diameter, partKey, false,
          { stroke: ink, fill: part.filled ? ink : this.markerBackground(), roughness: pen.roughness }, bounds);
      } else if (part.kind === 'outline') {
        this.outline(part.points, partKey, false, { ...pen, background: this.markerBackground() },
          pen.strokeGradient ? gradientBounds(part.points) : undefined);
      } else {
        this.line(part.points, partKey, false, pen);
      }
    }
  }

  arrow(
    points: Point[], marker: ArrowMarker, key: string, dashed = false, style?: ArrowPaint,
    sourceMarker?: ArrowMarker, sketchHeads = false, radii?: readonly number[],
  ): void {
    const last = points.length - 1;
    const route = [...points];
    const ends = [
      { at: 0, marker: sourceMarker ?? 'none', side: 'source' },
      { at: last, marker, side: 'target' },
    ] as const;
    const heads = ends.flatMap<ArrowHeadGeometry>(end => {
      if (style?.headColor === 'none') return [];
      const tip = points[end.at];
      const { marker, half } = typeof end.marker === 'string' ? { marker: end.marker, half: undefined } : end.marker;
      if (!tip || marker === 'none') return [];
      const neighbors = end.side === 'source' ? points : [...points].reverse();
      const inside = neighbors.find(point => point.x !== tip.x || point.y !== tip.y);
      if (!inside) return [];
      const segment = Math.hypot(tip.x - inside.x, tip.y - inside.y);
      const ux = (tip.x - inside.x) / segment;
      const uy = (tip.y - inside.y) / segment;
      const at = (distance: number, wing = 0) => ({ x: tip.x - ux * distance + uy * wing, y: tip.y - uy * distance - ux * wing });
      if (isExtendedArrowMarker(marker)) {
        const head = extendedArrowHead(marker, segment, at);
        route[end.at] = head.back;
        return [{ side: end.side, marker, head }];
      }
      const diamond = marker.startsWith('diamond');
      const open = marker === 'open';
      const notched = (marker === 'triangle-notched' || marker === 'arrow-notched') && !half;
      const narrow = marker === 'arrow-filled' || marker === 'arrow-notched';
      const dotted = marker === 'triangle-dots';
      const crossing = marker === 'non-navigable';
      const measured = sourceMarker !== undefined;
      const depth = narrow || (measured && open) ? 12 : sketchHeads && (diamond || crossing) ? 16 : measured ? 17 : 16;
      const shaftRatio = diamond ? 1.5 : dotted ? 26 / 17 : 1;
      const length = Math.min(depth, segment / shaftRatio);
      const scale = length / depth;
      const radius = measured ? (narrow ? 5 : 7) * scale : length * 0.49;
      const left = at(length, radius), right = at(length, -radius);
      // Join each filled glyph at its inner edge. A notch joins the
      // shaft closer to the tip than the two outer wings.
      const back = at(length * (diamond ? 1.5 : notched ? 0.6 : 1));
      const stem = dotted ? [back, at(length * shaftRatio)] : undefined;
      const dots = dotted ? [at(length + 5 * scale, 6 * scale), at(length + 5 * scale, -6 * scale)] : undefined;
      if (!open) route[end.at] = stem?.[1] ?? back;
      let vertices = crossing ? [at(4 * scale, 5 * scale), at(12 * scale, -5 * scale),
        at(4 * scale, -5 * scale), at(12 * scale, 5 * scale)]
        : open ? [left, tip, right] : diamond || notched ? [tip, left, back, right] : [tip, left, right];
      if (half) {
        // PlantUML “Change arrow style” selects the visible upper or
        // lower wing. Reversing the shaft swaps the projected sides.
        // https://plantuml.com/sequence-diagram
        const wing = (half === 'top') === (ux > 0) ? left : right;
        vertices = open ? [wing, tip] : [tip, back, wing];
      }
      return [{ side: end.side, marker, vertices, stem, dots, scale }];
    });
    this.line(route, key, dashed, style, radii);
    // Endpoint glyphs retain their ordinary pen. The author's width
    // and pattern belong to the shaft while ink and roughness are shared.
    const roughness = style?.roughness === undefined ? undefined : Math.min(1, style.roughness);
    if (!heads.length) return;
    const base = style?.headColor ?? style?.color;
    const scalar = base === undefined ? this.backend.ink : this.paint(base);
    // An explicit scalar glyph color overrides the inherited shaft
    // gradient. A separate head gradient still owns both glyph stops.
    const gradient = style?.headGradient === undefined && style?.headColor === undefined
      ? style?.strokeGradient : style?.headGradient;
    for (const end of heads) {
      const { side, marker } = end;
      const headKey = side === 'source' ? `${key}:source-head` : `${key}:head`;
      const pen = { color: scalar, strokeGradient: gradient, roughness };
      if ('head' in end) {
        this.drawExtendedArrowHead(end.head, headKey, pen);
        continue;
      }
      const { vertices, stem, dots, scale } = end;
      if (marker === 'open') {
        this.line(vertices, headKey, false, pen);
        continue;
      }
      if (marker === 'non-navigable') {
        this.line(vertices.slice(0, 2), headKey + ':down', false, pen);
        this.line(vertices.slice(2), headKey + ':up', false, pen);
        continue;
      }
      const filled = marker.endsWith('-filled') || marker.endsWith('-notched');
      const bounds = gradient ? gradientBounds(vertices) : undefined;
      if (roughness !== undefined || sketchHeads) {
        const background = filled ? gradient ?? scalar : this.markerBackground();
        this.outline(vertices, headKey, false, { ...pen, background }, bounds);
        // A dotted triangle keeps the two dots behind its base. The short
        // stem joins that base at the shaft center between the dots.
        if (stem) this.line(stem, headKey + ':stem', false, pen);
        for (const [index, dot] of (dots ?? []).entries()) this.ellipse(dot, 3 * scale, 3 * scale,
          headKey + ':dot:' + index, true, { stroke: gradient ?? scalar, fill: gradient ?? scalar, roughness }, bounds);
        continue;
      }
      const color = gradient ? this.paint(gradient, bounds) : scalar;
      const fill = filled ? color : this.paint(this.markerBackground());
      const coordinates = vertices.map(({ x, y }) => `${x},${y}`).join(' ');
      // SVG 2 §13.5.4 applies caps to open subpaths. Matching the cap
      // to the join keeps this closed head editable in legacy Visio,
      // which uses one LineCap cell for both properties.
      // https://www.w3.org/TR/SVG2/painting.html#LineCaps
      this.parts.push(`<polygon points="${coordinates}" fill="${fill}" stroke="${color}" stroke-width="${this.backend.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }

  visibilityIcon(x: number, y: number, size: number, visibility: 'public' | 'private' | 'protected' | 'package'): void {
    const styles = {
      public: { shape: 'circle', ink: '#038048', fill: '#84be84' },
      private: { shape: 'square', ink: '#c82930', fill: 'none' },
      protected: { shape: 'diamond', ink: '#b86608', fill: 'none' },
      package: { shape: 'triangle', ink: '#6f35a0', fill: 'none' },
    };
    const { shape, ink, fill } = styles[visibility];
    const edge = `data-visibility-icon="${visibility}" stroke="${ink}" fill="${fill}"`;
    if (shape === 'circle') this.parts.push(`<circle cx="${x + size / 2}" cy="${y}" r="${size / 2}" ${edge}/>`);
    else if (shape === 'square') this.parts.push(`<rect x="${x}" y="${y - size / 2}" width="${size}" height="${size}" ${edge}/>`);
    else {
      const points = shape === 'diamond'
        ? `${x},${y} ${x + size / 2},${y - size / 2} ${x + size},${y} ${x + size / 2},${y + size / 2}`
        : `${x},${y + size / 2} ${x + size / 2},${y - size / 2} ${x + size},${y + size / 2}`;
      this.parts.push(`<polygon points="${points}" ${edge}/>`);
    }
  }

  text(
    value: string, x: number, top: number, size = FONT_SIZE,
    align: 'left' | 'center' | 'right' = 'center',
    { textFormat, structured, typography, textPaint, linkPaint, legacyTextColor, wrapWidth, halo, ...style }: {
      italic?: boolean; underline?: boolean; textFormat?: TextFormat; structured?: boolean; typography?: RichStyle;
      textPaint?: TextPaint; linkPaint?: ScopedLinkPaint; legacyTextColor?: string; wrapWidth?: number; halo?: BackgroundPaint | true;
    } = {},
  ): void {
    const metrics = textMetricsFor(this.backend.text, textFormat);
    const page = this.pageBackground ?? defaultPageBackground;
    const clearHalo = typeof halo === 'string' && colorHex(halo)?.slice(7) === '00';
    const haloPaint = halo === true || clearHalo ? page : halo;
    const haloInk = haloPaint === undefined ? undefined : this.paint(haloPaint);
    const legacy = legacyTextColor ? documentPaletteStroke(legacyTextColor, this.backend.id) : undefined;
    const textInk = (cell?: string) => textPaint ? resolveTextColor(textPaint.color, page,
      textPaint.contrastBackground === 'page' ? undefined : cell ?? textPaint.background) : legacy;
    const layout = typography || value.includes('\t') ? styledCaption(value, metrics, size, typography ?? style, structured, wrapWidth)
      : (structured ? metrics.richBlock?.(value, size, style) : undefined) ?? metrics.richLine?.(value, size, style);
    if (layout?.marked) {
      const linkColor = linkPaint?.color ?? this.linkOptions?.color;
      const linkOptions = linkPaint?.underline === undefined
        ? this.linkOptions : { ...this.linkOptions, underline: linkPaint.underline };
      this.parts.push(richSvg(layout, x, top, align, this.backend.ink, face => {
        if (face.family !== this.backend.text.family) this.usedFaces.set(face.family, face);
        if (face.registered) {
          const { name, source, notices } = face.registered;
          let record = this.fontNotices.get(name);
          if (!record) this.fontNotices.set(name, record = { source, notices: new Set() });
          for (const notice of notices) record.notices.add(notice);
        }
      }, {
        text: textInk,
        halo: haloInk,
        linkOptions,
        linkDash: linkPaint?.dash,
        sprite: (name, resource, ink, tint) => {
          const key = JSON.stringify(resource.kind === 'svg' ? [name, ink, tint] : [name, ink]);
          const saved = this.graphicDefinitions.get(key);
          if (saved) return saved;
          const definition = resource.kind === 'svg'
            ? svgSpriteDefinition(name, resource, ink, tint, this.backend.text) : bitmapSpriteDefinition(name, resource, ink);
          this.paintDefinitions.add(definition.svg);
          this.graphicDefinitions.set(key, definition.id);
          return definition.id;
        },
        emoji: (code, resource, reference) => {
          this.emojiUsed = true;
          const variant = reference.color ?? (reference.grayscale ? 'gray' : 'color');
          const key = `emoji:${code}:${variant}`;
          const saved = this.graphicDefinitions.get(key);
          if (saved) return saved;
          const definition = svgSpriteDefinition(key, paintEmoji(resource, reference), '#000000', undefined, this.backend.text);
          this.paintDefinitions.add(definition.svg);
          this.graphicDefinitions.set(key, definition.id);
          return definition.id;
        },
        formulaPainted: () => { this.mathUsed = true; },
        image: (source, resource) => {
          const digest = createHash('sha256').update(JSON.stringify(resource)).digest('hex');
          const id = 'inkstick-image-' + digest;
          if (this.graphicDefinitions.has(id)) return id;
          const uri = inlineImageUri(resource, this.backend.text);
          this.paintDefinitions.add(`<image id="${id}" data-image-definition="${escapeXml(source)}" width="${resource.width}" height="${resource.height}" href="${uri}"/>`);
          this.graphicDefinitions.set(id, id);
          return id;
        },
        subdiagram: (name, resource) => {
          for (const notice of resource.notices) this.childNotices.add(svgNotice(notice.attribute, notice.text));
          const id = 'inkstick-subdiagram-' + resource.digest;
          if (!this.graphicDefinitions.has(id)) {
            this.paintDefinitions.add(`<image id="${id}" data-subdiagram-definition="${escapeXml(name)}" width="${resource.width}" height="${resource.height}" href="${resource.uri}"/>`);
            this.graphicDefinitions.set(id, id);
          }
          return id;
        },
        // Excalidraw document captions inherit their decorative stroke.
        // Boxed classifier text uses the shared one-unit underline.
        linkDefaultWidth: linkPaint?.styledDocumentCaption && this.backend.id === 'excalidraw' ? 1.5 : 1,
        requiredUnderline: style.underline,
        // Contrast follows the inline link's cell or associated surface.
        // Whole-owner links keep the text paint supplied by their owner.
        link: cell => linkColor === undefined ? documentPaletteStroke('blue', this.backend.id)
          : resolveTextColor(linkColor, page, cell ?? this.linkSurface ?? linkPaint?.background ?? textPaint?.background),
        // A table's default border uses its containing frame. A text
        // override asking for page contrast only changes glyph paint.
        table: textPaint ? resolveTextColor(textPaint.color, page, textPaint.background) : legacy,
      }));
      return;
    }
    const anchor = { left: 'start', center: 'middle', right: 'end' }[align];
    const y = top + metrics.baseline(size);
    const decoration = (style.italic ? ' font-style="italic"' : '') + (style.underline ? ' text-decoration="underline"' : '');
    this.parts.push(`<text x="${x}" y="${y}" font-family="${metrics.family}" font-size="${size}" text-anchor="${anchor}" fill="${this.backend.ink}"${decoration}${textHaloAttributes(haloInk)}>${escapeXml(value)}</text>`);
  }

  svg(width: number, height: number): string {
    // Embedding the measured font makes the layout portable across viewers.
    const { family, embeddedFont } = this.backend.text;
    const surface = this.paint(this.pageBackground ?? defaultPageBackground);
    const definitions = this.paintDefinitions.size ? `<defs>${[...this.paintDefinitions].join('')}</defs>\n` : '';
    const extra: string[] = [], captured: string[] = [];
    for (const face of this.usedFaces.values()) {
      const kind = face.registered?.kind ?? 'ttf';
      const format = kind === 'otf' ? 'opentype' : 'truetype';
      // The alias already designates the selected, fully shaped face.
      // State the normalized descriptors so other consumers can reuse it.
      const descriptors = face.registered ? ';font-weight:400;font-style:normal' : '';
      const target = face.registered ? captured : extra;
      target.push(`@font-face{font-family:'${face.family}';src:url(data:font/${kind};base64,${face.embeddedFont}) format('${format}')${descriptors}}`);
    }
    const notices = [...this.usedFaces.keys()].some(name=>name.startsWith('Inkstick CJK '))
      ? svgNotice('data-inkstick-cjk-license', cjkFontNotice()) : '';
    const registered = captured.length ? `<style data-inkstick-font-assets="true">${captured.join('')}</style>\n` : '';
    const attribution = [...this.fontNotices].map(([name, { source, notices }]) =>
      svgNotice('data-inkstick-font-license', [name, source ?? '', [...notices].join('\n\n')].join('\n')));
    const emoji = this.emojiUsed
      ? svgNotice('data-inkstick-emoji-license', emojiArtifactNotice) : '';
    const math = this.mathUsed
      ? svgNotice('data-inkstick-math-license', mathArtifactNotice) : '';
    const licenses = [...new Set([notices, ...attribution, emoji, math, ...this.childNotices])].join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n` +
      `<style>@font-face{font-family:'${family}';src:url(data:font/ttf;base64,${embeddedFont}) format('truetype')}${extra.join('')}</style>\n` +
      registered + licenses + definitions +
      `<rect width="100%" height="100%" fill="${surface}"/>\n${this.parts.join('\n')}\n</svg>\n`;
  }
}
