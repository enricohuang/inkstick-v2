import { createHash } from 'node:crypto';
import { resolveHyperlinkTarget } from '../hyperlinks.js';
import type { HyperlinkOptions } from '../model.js';
import type { Sprite } from '../sprites.js';
import type { InlineImage } from '../images.js';
import type { SvgSprite } from '../svg-sprites.js';
import type { EmojiReference } from '../emoji.js';
import type { RichLayout } from './rich-layout.js';
import type { PreparedSubdiagram } from './subdiagrams.js';
import { escapeXml, type TextMetrics } from './text.js';

interface CaptionPaint {
  halo?: string;
  text?(surface?: string): string | undefined;
  table?: string;
  link?(surface?: string): string;
  linkOptions?: HyperlinkOptions;
  linkDash?: readonly number[];
  linkDefaultWidth?: number;
  requiredUnderline?: boolean;
  sprite?(name: string, resource: Sprite, color: string, tint?: string): string;
  image?(source: string, resource: InlineImage): string;
  subdiagram?(name: string, resource: PreparedSubdiagram): string;
  emoji?(code: string, resource: Readonly<SvgSprite>, reference: EmojiReference): string;
  formulaPainted?(): void;
}

function inlineOwnership(content: string, href: string | undefined, title: string | undefined, target?: string): string {
  const tooltip = title === undefined ? '' : `<title>${escapeXml(title)}</title>`;
  const body = tooltip + content;
  if (href) return `<a href="${escapeXml(href)}" target="${escapeXml(target ?? '_top')}">${body}</a>`;
  return tooltip ? `<g data-inline-tooltip="true">${body}</g>` : body;
}

/** SVG 2 §13.8 puts the outline behind the glyph fill while
 * leaving the original text and its shape available to readers.
 * https://www.w3.org/TR/SVG2/painting.html#PaintOrder */
export function textHaloAttributes(color: string | undefined): string {
  return color === undefined ? '' : ` stroke="${color}" stroke-width="6" stroke-linejoin="round" paint-order="stroke fill"`;
}

function wave(width: number, amplitude: number): string {
  const pieces: string[] = [];
  const period = amplitude * 4;
  for (let x = 0; x < width; x += period) {
    const span = Math.min(width - x, period);
    pieces.push(`q ${span / 4} ${amplitude} ${span / 2} 0 t ${span / 2} 0`);
  }
  return pieces.join(' ');
}

export function richSvg(
  layout: RichLayout, x: number, top: number, align: 'left' | 'center' | 'right', ink: string,
  useFace: (face: TextMetrics) => void, paint: CaptionPaint = {},
): string {
  const output: string[] = [];
  const configuredUnderline = paint.linkOptions?.underline;
  const linkWidth = typeof configuredUnderline === 'number' ? configuredUnderline
    : configuredUnderline === false ? 0 : paint.linkDefaultWidth ?? 1;
  const linkedCaptionWidth = paint.requiredUnderline && typeof configuredUnderline !== 'number' ? 1 : linkWidth || 1;
  // SVG 2 §13.5.6 repeats odd lists and treats a zero sum as solid.
  // An empty authored array likewise clears a previously resolved pattern.
  // https://www.w3.org/TR/SVG2/painting.html#StrokeDashing
  const dash = paint.linkDash?.some(length => length > 0) ? paint.linkDash.join(' ') : undefined;
  let y = top;
  for (const line of layout.lines) {
    const left = x - (align === 'center' ? line.width / 2 : align === 'right' ? line.width : 0);
    if (line.kind) output.push(`<g data-rich-block="${line.kind}">`);
    for (const primitive of line.primitives ?? []) {
      if (primitive.kind === 'rect') {
        output.push(`<rect x="${left + primitive.x}" y="${y + primitive.y}" width="${primitive.width}" height="${primitive.height}" fill="${primitive.fill}"/>`);
      } else if (primitive.kind === 'circle') {
        output.push(`<circle cx="${left + primitive.x}" cy="${y + primitive.y}" r="${primitive.radius}" fill="${ink}"/>`);
      } else {
        const dash = primitive.dash ? ` stroke-dasharray="${primitive.dash}"` : '';
        const stroke = primitive.stroke ?? (line.kind === 'table' ? paint.table : undefined) ?? ink;
        output.push(`<line x1="${left + primitive.x1}" y1="${y + primitive.y1}" x2="${left + primitive.x2}" y2="${y + primitive.y2}" stroke="${stroke}" stroke-width="${primitive.strokeWidth ?? 1}"${dash}/>`);
      }
    }
    for (const run of line.runs) {
      if (run.size === 0 && !run.graphic) continue;
      const px = left + run.x, py = y + run.baseline;
      const { style, size, width } = run;
      const href = style.href && resolveHyperlinkTarget({ href: style.href }, paint.linkOptions?.topUrl);
      const color = href ? paint.link?.(run.contrastSurface) ?? '#0000ff' : style.color ?? paint.text?.(run.contrastSurface) ?? ink;
      const graphic = run.graphic;
      if (graphic) {
        if (graphic.kind === 'diagram') {
          const id = paint.subdiagram?.(graphic.id, graphic.asset);
          if (id) {
            const child = `<use href="#${id}" data-subdiagram="${escapeXml(graphic.id)}" role="img" aria-label="${escapeXml(run.text)}" transform="translate(${px} ${py})"/>`;
            output.push(inlineOwnership(child, href, style.tooltip ?? href, paint.linkOptions?.target));
          }
          continue;
        }
        if (graphic.kind === 'math') {
          const { asset, height, reference } = graphic;
          if (width > 0 && height > 0) {
            const key = createHash('sha256').update(JSON.stringify(reference)).digest('hex');
            const id = paint.sprite?.('math:' + key, asset, color);
            if (id) {
              paint.formulaPainted?.();
              const label = escapeXml(reference.source);
              const transform = `translate(${px} ${py}) scale(${width / asset.width} ${height / asset.height})`;
              const box = style.background
                ? `<rect x="${px}" y="${py}" width="${width}" height="${height}" fill="${style.background}"/>` : '';
              const formula = `<use href="#${id}" data-math="${reference.syntax}" role="img" aria-label="${label}" transform="${transform}"><title>${label}</title></use>`;
              output.push(inlineOwnership(box + formula, href, style.tooltip ?? href, paint.linkOptions?.target));
            }
          }
          continue;
        }
        if (graphic.kind === 'qrcode') {
          const { asset, height, source } = graphic;
          const key = createHash('sha256').update(source).digest('hex');
          const id = paint.sprite?.('qrcode:' + key, asset, '#000000');
          if (id) {
            // SVG 2 §8.5 positions the measured symbol. Align the white
            // margin and its modules to logical pixels before rasterization.
            // https://www.w3.org/TR/SVG2/coords.html#TransformProperty
            const transform = `translate(${Math.round(px)} ${Math.round(py)}) scale(${width / asset.width} ${height / asset.height})`;
            const payload = escapeXml(source);
            const symbol = `<use href="#${id}" data-qrcode="true" role="img" aria-label="${payload}" transform="${transform}"><title>${payload}</title></use>`;
            output.push(inlineOwnership(symbol, href, style.tooltip ?? href, paint.linkOptions?.target));
          }
          continue;
        }
        const { asset, height } = graphic;
        // The icon's clearance belongs to the caption footprint. Use
        // the remaining measured viewport to transform the source path.
        const clearance = graphic.kind === 'icon' ? 2 : 0;
        const id = width <= clearance || height <= clearance ? undefined : graphic.kind === 'image'
          ? paint.image?.(graphic.source, graphic.asset)
          : graphic.kind === 'emoji' ? paint.emoji?.(graphic.code, graphic.asset, graphic.reference)
          : paint.sprite?.(graphic.kind === 'icon' ? `openiconic:${graphic.name}` : graphic.name, graphic.asset,
            graphic.tint ?? color, graphic.tint);
        if (id) {
          const identity = graphic.kind === 'image' ? `data-image="${escapeXml(graphic.source)}"`
            : graphic.kind === 'emoji' ? `data-emoji="${escapeXml(graphic.reference.name)}" data-emoji-code="${graphic.code}"`
            : `data-${graphic.kind}="${escapeXml(graphic.name)}" x="0" y="0"`;
          const transform = `translate(${px} ${py}) scale(${(width - clearance) / asset.width} ${(height - clearance) / asset.height})`;
          const fill = style.background
            ? `<rect x="${px}" y="${py}" width="${width}" height="${height}" fill="${style.background}"/>` : '';
          const glyph = `<use href="#${id}" ${identity} transform="${transform}"/>`;
          output.push(inlineOwnership(fill + glyph, href, style.tooltip ?? href, paint.linkOptions?.target));
        }
        continue;
      }
      useFace(run.face);
      const background = style.background
        ? `<rect x="${px}" y="${py - size}" width="${width}" height="${size * 1.22}" fill="${style.background}" />` : '';
      // CSS Transforms Level 1 §§7.3 and 9.1. Match the measured cell
      // horizontally while retaining the selected glyph and its baseline.
      // https://www.w3.org/TR/css-transforms-1/#svg-transform-functions
      const scale = run.glyphScale === undefined || run.glyphScale === 1 ? '' : ` scale(${run.glyphScale} 1)`;
      const transform = `translate(${px} ${py})${style.italic ? ' skewX(-12)' : ''}${scale}`;
      const stroke = run.stroke ? ` stroke="${color}" stroke-width="${run.stroke}" stroke-linejoin="round"` : '';
      const halo = textHaloAttributes(paint.halo);
      const attributes = `font-family="${escapeXml(run.face.family)}" font-size="${size}" transform="${transform}"`;
      const glyphs = escapeXml(run.text);
      // Synthetic weight uses its own foreground stroke, so it needs
      // a decorative outline layer beneath the shaped text.
      const underlay = stroke && halo ? `<text aria-hidden="true" ${attributes} fill="none" xml:space="preserve"${halo}>${glyphs}</text>` : '';
      const caption = underlay + `<text data-rich-run="true" ${attributes} fill="${color}" xml:space="preserve"${stroke || halo}>${glyphs}</text>`;
      const lineAt = (offset: number, paint: string, strokeWidth?: number, pattern?: string) =>
        `<path d="M ${px} ${py + offset} h ${width}" stroke="${paint}" fill="none"` +
        (strokeWidth === undefined ? '' : ` stroke-width="${strokeWidth}"`) +
        (pattern === undefined ? '' : ` stroke-dasharray="${pattern}"`) + '/>';
      // A classifier may require an underline on the caption itself. Draw
      // that underline even when the inline link clears its decoration.
      // UML 2.5.1 §§9.4.4 and 9.8.4, https://www.omg.org/spec/UML/2.5.1/PDF
      // PlantUML “Using Hyperlinks”, https://plantuml.com/link
      const decoration = paint.requiredUnderline || (style.href ? href && linkWidth : style.underline);
      const underline = decoration ? lineAt(size * .12, style.underlineColor ?? color,
        href ? linkedCaptionWidth : undefined, href && !paint.requiredUnderline ? dash : undefined) : '';
      const strike = style.strike ? lineAt(-size * .32, style.strikeColor ?? color) : '';
      const waveHeight = Math.max(1, size * .07);
      const waveline = style.wave
        ? `<path d="M ${px} ${py + size * .22} ${wave(width, waveHeight)}" fill="none" stroke="${style.waveColor ?? color}"/>` : '';
      // SVG 2 §16.2 uses a local <a> with the href attribute. The
      // measured link span owns its decoration and optional title.
      output.push(inlineOwnership(background + caption + underline + strike + waveline, href, style.tooltip ?? href, paint.linkOptions?.target));
    }
    if (line.kind) output.push('</g>');
    y += line.height;
  }
  return output.join('');
}
