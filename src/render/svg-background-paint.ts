import { createHash } from 'node:crypto';
import { colorHex } from '../colors.js';
import type { BackgroundPaint, Diagram, LinearGradient } from '../model.js';

const axes: Record<LinearGradient['direction'], [string, string, string, string]> = {
  horizontal: ['0%', '50%', '100%', '50%'],
  vertical: ['50%', '0%', '50%', '100%'],
  'diagonal-down': ['0%', '0%', '100%', '100%'],
  'diagonal-up': ['0%', '100%', '100%', '0%'],
};

function stop(color: string, offset: number): string {
  // CSS Color 4 §5.2 and SVG 2 §14.2.4. Carry alpha separately so
  // independent SVG consumers agree on stop color and opacity.
  // https://www.w3.org/TR/css-color-4/#hex-notation
  // https://www.w3.org/TR/SVG2/pservers.html#GradientStops
  const alpha = color.length === 9 ? ` stop-opacity="${parseInt(color.slice(7), 16) / 255}"` : '';
  return `<stop offset="${offset}%" stop-color="${color.slice(0, 7)}"${alpha}/>`;
}

/** SVG 2 §14.2.2 uses one bounding-box axis for the painted surface.
 * Identical resolved stops share a stable ID independent of seed and layout.
 * https://www.w3.org/TR/SVG2/pservers.html#LinearGradients */
export function svgBackgroundPaint(paint: BackgroundPaint): { fill: string; definition?: string } {
  if (typeof paint === 'string') return { fill: colorHex(paint)! };
  const from = colorHex(paint.from)!.toLowerCase(), to = colorHex(paint.to)!.toLowerCase();
  const key = JSON.stringify([paint.direction, from, to]);
  const id = 'inkstick-gradient-' + createHash('sha256').update(key).digest('hex');
  const [x1, y1, x2, y2] = axes[paint.direction];
  return { fill: `url(#${id})`, definition:
    `<linearGradient id="${id}" gradientUnits="objectBoundingBox" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
    stop(from, 0) + stop(to, 100) + '</linearGradient>' };
}

/** Source-order skin rules share a page target. Specificity rules outrank
 * those legacy rules, and explicit canonical paint overrides either form. */
export function pageBackground(diagram: Pick<Diagram, 'type' | 'pageStyle' | 'styleRules'>): BackgroundPaint | undefined {
  if (diagram.pageStyle?.background !== undefined) return diagram.pageStyle.background;
  let background: BackgroundPaint | undefined, rank = -1;
  for (const { selector, style } of diagram.styleRules ?? []) {
    if (selector.diagram && selector.diagram !== diagram.type) continue;
    const next = selector.cascade === 'source-order' ? 0 : 1;
    if (next < rank || style.background === undefined) continue;
    background = style.background;
    rank = next;
  }
  return background;
}
