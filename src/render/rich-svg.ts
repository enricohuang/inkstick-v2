import { resolveHyperlinkTarget } from '../hyperlinks.js';
import type { HyperlinkOptions } from '../model.js';
import type { RichLayout } from './rich-layout.js';
import { escapeXml, type TextMetrics } from './text.js';

interface CaptionPaint {
  halo?: string;
  text?(surface?: string): string | undefined;
  table?: string;
  link?(surface?: string): string;
  linkOptions?: HyperlinkOptions;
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
      if (run.size === 0) continue;
      useFace(run.face);
      const px = left + run.x, py = y + run.baseline;
      const { style, size, width } = run;
      const href = style.href && resolveHyperlinkTarget({ href: style.href }, paint.linkOptions?.topUrl);
      const color = href ? paint.link?.(run.contrastSurface) ?? '#0000ff' : style.color ?? paint.text?.(run.contrastSurface) ?? ink;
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
      const lineAt = (offset: number, paint: string, strokeWidth?: number) =>
        `<path d="M ${px} ${py + offset} h ${width}" stroke="${paint}" fill="none"${strokeWidth === undefined ? '' : ` stroke-width="${strokeWidth}"`}/>`;
      // Link decoration follows the resolved caption policy inside an explicit
      // underline span. Fonts and placement were already measured.
      // PlantUML “Using Hyperlinks”, skinparam for link appearance.
      // https://plantuml.com/link
      const configuredUnderline = paint.linkOptions?.underline ?? true;
      const linkWidth = typeof configuredUnderline === 'boolean' ? Number(configuredUnderline) : configuredUnderline;
      const underline = style.href
        ? href && linkWidth ? lineAt(size * .12, style.underlineColor ?? color, linkWidth) : ''
        : style.underline ? lineAt(size * .12, style.underlineColor ?? color) : '';
      const strike = style.strike ? lineAt(-size * .32, style.strikeColor ?? color) : '';
      const waveHeight = Math.max(1, size * .07);
      const waveline = style.wave
        ? `<path d="M ${px} ${py + size * .22} ${wave(width, waveHeight)}" fill="none" stroke="${style.waveColor ?? color}"/>` : '';
      const title = style.tooltip ?? href;
      const tooltip = title === undefined ? '' : `<title>${escapeXml(title)}</title>`;
      const body = tooltip + background + caption + underline + strike + waveline;
      // SVG 2 §16.2 uses a local <a> with the href attribute. The
      // measured link span owns its decoration and optional title.
      output.push(href ? `<a href="${escapeXml(href)}" target="${escapeXml(paint.linkOptions?.target ?? '_top')}">${body}</a>`
        : tooltip ? `<g data-inline-tooltip="true">${body}</g>` : body);
    }
    if (line.kind) output.push('</g>');
    y += line.height;
  }
  return output.join('');
}
