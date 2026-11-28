import { colorHex } from '../colors.js';
import type { BackgroundPaint, TextColor } from '../model.js';

/** PlantUML “Colors”, Automatic Font Color, defines the branch order.
 * https://plantuml.com/color
 * Scalar contrast uses weighted sRGB at 128 after compositing over white
 * (W3C Compositing and Blending Level 1 §5.1). A gradient selects the dark
 * branch regardless of its stops. A fully transparent local surface uses
 * the page so a frame carrying transparent paint behaves like a bare label.
 * https://www.w3.org/TR/compositing-1/#simplealphacompositing */
export function resolveTextColor(color: TextColor, page: BackgroundPaint, surface: BackgroundPaint = page): string {
  if (typeof color === 'string') return colorHex(color)!;
  const localHex = typeof surface === 'string' ? colorHex(surface) : undefined;
  const background = localHex?.endsWith('00') && localHex.length === 9 ? page : surface;
  if (typeof background !== 'string') return colorHex(color.dark)!;
  const hex = colorHex(background)!;
  const [red, green, blue] = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
  const alpha = hex.length === 9 ? Number.parseInt(hex.slice(7), 16) : 255;
  const lightness = (299 * red! + 587 * green! + 114 * blue!) * alpha + 255000 * (255 - alpha);
  return colorHex(lightness < 128000 * 255 ? color.dark : color.light)!;
}
