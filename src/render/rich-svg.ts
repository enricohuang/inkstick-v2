import type { RichLayout } from './rich-layout.js';
import { escapeXml, type TextMetrics } from './text.js';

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
  useFace: (face: TextMetrics) => void,
): string {
  const output: string[] = [];
  let y = top;
  for (const line of layout.lines) {
    const left = x - (align === 'center' ? line.width / 2 : align === 'right' ? line.width : 0);
    for (const run of line.runs) {
      if (run.size === 0) continue;
      useFace(run.face);
      const px = left + run.x, py = y + run.baseline;
      const { style, size, width } = run;
      const color = style.color ?? (style.href ? '#0000ff' : ink);
      const background = style.background
        ? `<rect x="${px}" y="${py - size}" width="${width}" height="${size * 1.22}" fill="${style.background}" />` : '';
      const transform = `translate(${px} ${py})${style.italic ? ' skewX(-12)' : ''}`;
      const stroke = run.stroke ? ` stroke="${color}" stroke-width="${run.stroke}" stroke-linejoin="round"` : '';
      const caption = `<text data-rich-run="true" font-family="${escapeXml(run.face.family)}" font-size="${size}" transform="${transform}" fill="${color}" xml:space="preserve"${stroke}>${escapeXml(run.text)}</text>`;
      const lineAt = (offset: number, paint: string) =>
        `<path d="M ${px} ${py + offset} h ${width}" stroke="${paint}" fill="none"/>`;
      const underline = style.underline ? lineAt(size * .12, style.underlineColor ?? color) : '';
      const strike = style.strike ? lineAt(-size * .32, style.strikeColor ?? color) : '';
      const waveHeight = Math.max(1, size * .07);
      const waveline = style.wave
        ? `<path d="M ${px} ${py + size * .22} ${wave(width, waveHeight)}" fill="none" stroke="${style.waveColor ?? color}"/>` : '';
      const tooltip = style.tooltip === undefined ? '' : `<title>${escapeXml(style.tooltip)}</title>`;
      const body = tooltip + background + caption + underline + strike + waveline;
      // SVG 2 §16.2 uses a local <a> with the href attribute. The
      // measured link span owns its decoration and optional title.
      output.push(style.href ? `<a href="${escapeXml(style.href)}">${body}</a>`
        : tooltip ? `<g>${body}</g>` : body);
    }
    y += line.height;
  }
  return output.join('');
}
