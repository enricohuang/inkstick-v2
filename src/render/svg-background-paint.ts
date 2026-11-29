import { createHash } from 'node:crypto';
import { colorHex } from '../colors.js';
import type { BackgroundPaint, LinearGradient } from '../model.js';

const axes: Record<LinearGradient['direction'], [number, number, number, number]> = {
  horizontal: [0, 0.5, 1, 0.5],
  vertical: [0.5, 0, 0.5, 1],
  'diagonal-down': [0, 0, 1, 1],
  'diagonal-up': [0, 1, 1, 0],
};

export interface GradientBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function gradientBounds(points: readonly { x: number; y: number }[]): GradientBounds {
  const xs = points.map(({ x }) => x), ys = points.map(({ y }) => y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs) - left, height = Math.max(...ys) - top;
  // SVG 2 §14.2.2.1 needs a usable vector even for a flat connector.
  const wide = Math.max(1, width), high = Math.max(1, height);
  return { x: left - (wide - width) / 2, y: top - (high - height) / 2, width: wide, height: high };
}


function stop(color: string, offset: number): string {
  // CSS Color 4 §5.2 and SVG 2 §14.2.4. Carry alpha separately so
  // independent SVG consumers agree on stop color and opacity.
  // https://www.w3.org/TR/css-color-4/#hex-notation
  // https://www.w3.org/TR/SVG2/pservers.html#GradientStops
  const alpha = color.length === 9 ? ` stop-opacity="${parseInt(color.slice(7), 16) / 255}"` : '';
  return `<stop offset="${offset}%" stop-color="${color.slice(0, 7)}"${alpha}/>`;
}

/** SVG 2 §§14.2.2.1 and 14.2.4 use a shared vector and color stops.
 * Shapes use their bounding box. Thin routes and endpoint glyphs pass
 * measured user-space bounds that keep both axes usable.
 * https://www.w3.org/TR/SVG2/pservers.html#LinearGradients */
export function svgBackgroundPaint(paint: BackgroundPaint, bounds?: GradientBounds): { fill: string; definition?: string } {
  if (typeof paint === 'string') return { fill: colorHex(paint)! };
  const from = colorHex(paint.from)!.toLowerCase(), to = colorHex(paint.to)!.toLowerCase();
  const key = JSON.stringify([paint.direction, from, to, ...(bounds ? [bounds.x, bounds.y, bounds.width, bounds.height] : [])]);
  const id = 'inkstick-gradient-' + createHash('sha256').update(key).digest('hex');
  const coordinates = axes[paint.direction];
  const mapped = bounds
    ? coordinates.map((part, index) => index % 2 === 0 ? bounds.x + part * bounds.width : bounds.y + part * bounds.height)
    : coordinates.map(part => (part * 100) + '%');
  const [x1, y1, x2, y2] = mapped;
  const units = bounds ? 'userSpaceOnUse' : 'objectBoundingBox';
  return { fill: `url(#${id})`, definition:
    `<linearGradient id="${id}" gradientUnits="${units}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
    stop(from, 0) + stop(to, 100) + '</linearGradient>' };
}
