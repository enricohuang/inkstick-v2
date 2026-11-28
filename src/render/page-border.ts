import { colorHex } from '../colors.js';
import type { PageBorder } from '../model.js';

export interface PageBorderLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  style: PageBorder & { color: string; width: number; roughness: number };
}

const visible = (color: string) => !/^#[0-9a-f]{6}00$/i.test(colorHex(color)!);

export function pageBorderDash(style: PageBorder): number[] | undefined {
  if (style.dash) return style.dash.some(length => length > 0) ? style.dash : undefined;
  if (style.line === 'dotted') return [1, 5];
  if (style.line === 'dashed') return [6, 5];
  return undefined;
}

/** Set the outline inside the finished sheet. Half a stroke width plus
 * room for the seeded sketch keeps the perimeter inside the viewport.
 * The stroke and joins follow SVG 2 §13.5.
 * https://www.w3.org/TR/SVG2/painting.html#StrokeProperties */
export function layoutPageBorder(style: PageBorder | undefined, width: number, height: number): PageBorderLayout | undefined {
  if (!style) return;
  const pen = style.width ?? 1, color = style.color ?? 'black';
  const minimum = Math.min(width, height);
  if (pen === 0 || pen >= minimum) return;
  const gradient = style.strokeGradient;
  if (gradient ? !visible(gradient.from) && !visible(gradient.to) : !visible(color)) return;
  const roughness = Math.min(style.roughness ?? 1, (minimum - pen) / 12);
  const inset = pen / 2 + 3 * roughness;
  return {
    x: inset, y: inset, width: width - 2 * inset, height: height - 2 * inset,
    style: { ...style, color, width: pen, roughness },
  };
}
