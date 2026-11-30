import type { Style } from '../model.js';
import type { Point } from './canvas.js';

export interface CornerBox extends Point {
  width: number;
  height: number;
}

export interface BoxCorners {
  radius: number;
  cut: number;
}

export const hasBoxCorners = (style?: Style): boolean =>
  style?.cornerRadius !== undefined || style?.cornerCut !== undefined;

/** PlantUML documents a round diameter and a diagonal cut. The
 * canonical model stores a radius and keeps both intents. Clamp a
 * nonzero cut first so a large request fits the measured silhouette.
 * https://plantuml.com/style-evolution
 * https://forum.plantuml.net/7485/diagonal-corner */
export function boxCorners(box: Pick<CornerBox, 'width' | 'height'>, style?: Style, defaultRadius = 0): BoxCorners {
  const limit = Math.min(box.width, box.height) / 2;
  const cut = Math.min(limit, style?.cornerCut ?? 0);
  return { cut, radius: cut > 0 ? 0 : Math.min(limit, style?.cornerRadius ?? defaultRadius) };
}

/** SVG 2 §9.3.7. The missing corner is either a diagonal or a
 * quadratic through the original corner control point. Keep the
 * path formula in step with the cardinal intersection below.
 * https://www.w3.org/TR/SVG2/paths.html#PathDataQuadraticBezierCommands */
export function cornerBoxPath({ x, y, width, height }: CornerBox, { radius, cut }: BoxCorners): string {
  const right = x + width, bottom = y + height;
  if (cut > 0) return `M ${x + cut} ${y} H ${right - cut} L ${right} ${y + cut} V ${bottom - cut} ` +
    `L ${right - cut} ${bottom} H ${x + cut} L ${x} ${bottom - cut} V ${y + cut} Z`;
  return `M ${x + radius} ${y} H ${right - radius} Q ${right} ${y} ${right} ${y + radius} ` +
    `V ${bottom - radius} Q ${right} ${bottom} ${right - radius} ${bottom} H ${x + radius} ` +
    `Q ${x} ${bottom} ${x} ${bottom - radius} V ${y + radius} Q ${x} ${y} ${x + radius} ${y} Z`;
}

export function cornerBoxContact(box: CornerBox, { radius, cut }: BoxCorners,
  side: 'north' | 'east' | 'south' | 'west', crossAxis: number): Point {
  const horizontal = side === 'east' || side === 'west';
  const start = horizontal ? box.y : box.x;
  const extent = horizontal ? box.height : box.width;
  const along = Math.max(0, Math.min(extent, crossAxis - start));
  const nearest = Math.min(along, extent - along);
  // A quadratic's distance along the first side is radius * t².
  // Solve for t to recover the inset from the other side, exactly.
  const inset = cut > 0 ? Math.max(0, cut - nearest)
    : nearest < radius ? radius * (1 - Math.sqrt(nearest / radius)) ** 2 : 0;
  return horizontal
    ? { x: side === 'west' ? box.x + inset : box.x + box.width - inset, y: start + along }
    : { x: start + along, y: side === 'north' ? box.y + inset : box.y + box.height - inset };
}
