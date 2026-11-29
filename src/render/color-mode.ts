import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { colorHex } from '../colors.js';
import type { ColorMode } from '../model.js';

const svgPaint = new Set([
  'fill', 'stroke', 'color', 'stop-color', 'flood-color', 'lighting-color',
  'data-svg-background', 'data-svg-foreground',
]);

/** PlantUML “Black and White” and “Reverse colors”. Channel samples from
 * PlantUML 1.2026.8 yield 76, 149 and 29 for pure red, green and blue.
 * CSS Color 4 §5.2 supplies the hexadecimal channel and alpha order.
 * https://plantuml.com/skinparam#black-and-white
 * https://www.w3.org/TR/css-color-4/#hex-notation */
export function colorModePaint(value: string, mode: ColorMode | undefined): string {
  if (!mode || mode === 'color') return value;
  const hex = colorHex(value.trim());
  if (!hex) return value;
  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);
  const grayscale = Math.floor((299 * red + 587 * green + 114 * blue) / 1000);
  const result = mode === 'reverse' ? 255 - grayscale : grayscale;
  const channel = result.toString(16).padStart(2, '0');
  return '#' + channel.repeat(3) + hex.slice(7);
}

/** Repaint the measured drawing. Resources and their URLs stay opaque,
 * including inline image data and local references to gradient paint. */
export function projectSvgPaint(svg: string, mode: ColorMode | undefined): string {
  if (!mode || mode === 'color') return svg;
  const root = new DOMParser({ onError: (_level, message) => { throw new Error('Invalid generated SVG: ' + message); } })
    .parseFromString(svg, 'image/svg+xml').documentElement;
  if (!root) throw new Error('Color projection requires a generated SVG element.');
  for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    for (const { name, value } of Array.from(element.attributes)) {
      if (svgPaint.has(name)) element.setAttribute(name, colorModePaint(value, mode));
      if (name === 'style') element.setAttribute(name, value.replace(/(^|;)(\s*([a-z-]+)\s*:\s*)([^;]+)/gi,
        (entry, start: string, declaration: string, property: string, paint: string) =>
          svgPaint.has(property.toLowerCase()) ? start + declaration + colorModePaint(paint, mode) : entry));
    }
  }
  root.setAttribute('data-color-mode', mode);
  return new XMLSerializer().serializeToString(root);
}
