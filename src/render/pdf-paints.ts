import { colorHex } from '../colors.js';

const fields = new Set(['fill', 'stroke', 'color', 'stop-color', 'flood-color', 'lighting-color']);

/** CSS Color 4 §5.2 permits alpha hexadecimal colors. SVG-to-PDFKit
 * accepts the equivalent rgba() paint and retains its channel opacity.
 * https://www.w3.org/TR/css-color-4/#hex-notation */
export function pdfPaint(value: string): string {
  const paint = value.trim();
  const shortAlpha = /^#([a-f0-9])([a-f0-9])([a-f0-9])([a-f0-9])$/i.exec(paint);
  const normalized = shortAlpha ? `#${shortAlpha.slice(1).map(digit => digit.repeat(2)).join('')}` : colorHex(paint);
  if (!normalized || normalized.length !== 9) return normalized ?? value;
  const bytes = [1, 3, 5, 7].map(index => parseInt(normalized.slice(index, index + 2), 16));
  return `rgba(${bytes[0]},${bytes[1]},${bytes[2]},${bytes[3]! / 255})`;
}

export function pdfPaintAttribute(name: string, value: string): string {
  if (fields.has(name)) return pdfPaint(value);
  if (name !== 'style') return value;
  return value.replace(/(^|;)\s*([a-z-]+)\s*:\s*([^;]+)/gi, (match, separator: string, property: string, paint: string) =>
    fields.has(property.toLowerCase()) ? `${separator}${property}:${pdfPaint(paint)}` : match);
}
