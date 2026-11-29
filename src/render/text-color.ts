import { colorHex } from '../colors.js';
import type { BackgroundPaint, TextColor } from '../model.js';

/** W3C Compositing and Blending Level 1 §5.1 defines alpha over the
 * backdrop. The source rule compares weighted sRGB against 128 after
 * compositing over white. Gradients select the dark branch as observed
 * in PlantUML. https://plantuml.com/color
 * https://www.w3.org/TR/compositing-1/#simplealphacompositing */
export function backgroundIsDark(background: BackgroundPaint): boolean {
  if (typeof background !== 'string') return true;
  const hex = colorHex(background);
  if (!hex) throw new TypeError('Use a literal background color.');
  const [red, green, blue] = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
  const alpha = hex.length === 9 ? Number.parseInt(hex.slice(7), 16) : 255;
  const lightness = (299 * red! + 587 * green! + 114 * blue!) * alpha + 255000 * (255 - alpha);
  return lightness < 128000 * 255;
}


/** A fully transparent local surface inherits the sheet for foreground
 * contrast. Without an alternate surface, use the supplied background. */
export function resolveTextColor(color: TextColor, page: BackgroundPaint, surface: BackgroundPaint = page): string {
  if (typeof color === 'string') return colorHex(color)!;
  const localHex = typeof surface === 'string' ? colorHex(surface) : undefined;
  const background = localHex?.endsWith('00') && localHex.length === 9 ? page : surface;
  return colorHex(backgroundIsDark(background) ? color.dark : color.light)!;
}
