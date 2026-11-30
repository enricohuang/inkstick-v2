import type { Spot, SpotStyle } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import { drawStyledCaption, measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import type { TextMetrics } from './text.js';

export interface SpotMetrics {
  radius: number;
  width: number;
  height: number;
  reserve: number;
  glyphHeight: number;
  caption?: StyledCaptionRow;
}

/** The measured glyph and ring share a reserved part of the header.
 * PlantUML Class “Specific Spot” supplies the mark and CSS Fonts 4 §5
 * supplies the selection of a registered face.
 * https://plantuml.com/class-diagram#4b62dd14f1d33739
 * https://www.w3.org/TR/2024/WD-css-fonts-4-20240201/#font-matching-algorithm */
export function measureSpot(spot: Spot, style: SpotStyle | undefined, text: TextMetrics): SpotMetrics {
  const glyphStyle = style?.text;
  const size = glyphStyle?.size ?? 14;
  const radius = style?.radius ?? (glyphStyle?.size === undefined ? 11 : 6 + Math.floor(size / 3));
  const diameter = radius > 0 ? 2 * radius + (style?.width ?? 0) : 0;
  const typography = glyphStyle && ['size', 'font', 'bold', 'italic', 'weight']
    .some(key => Reflect.get(glyphStyle, key) !== undefined);
  const caption = size > 0 && glyphStyle ? measureStyledCaption(spot.label, 0, text, { ...glyphStyle, size }, {}, false)[0] : undefined;
  const glyphWidth = size === 0 ? 0 : typography ? caption?.width ?? text.measure(spot.label, size) : 22;
  const glyphHeight = size === 0 ? 0 : typography ? Math.ceil(size * 1.45) : 18;
  const width = Math.max(diameter, glyphWidth);
  const height = Math.max(diameter, typography ? glyphHeight : 22);
  return { radius, width, height, reserve: width ? width + 8 : 0, glyphHeight, caption };
}

export function drawSpot(canvas: DrawingSurface, spot: Spot, style: SpotStyle | undefined, metrics: SpotMetrics,
  x: number, y: number, key: string): void {
  const { radius, caption, glyphHeight } = metrics;
  if (radius > 0) {
    if (style) canvas.roundedRectangle(x - radius, y - radius, 2 * radius, 2 * radius, radius, key,
      { background: spot.color, fill: 'solid', ...style });
    else canvas.ellipse({ x, y }, 2 * radius, 2 * radius, key, false, { fill: spot.color, fillStyle: 'solid' });
  }
  if (caption) drawStyledCaption(canvas, caption, x, x, y - glyphHeight / 2, 'center', style?.background ?? spot.color);
  else if (glyphHeight) canvas.text(spot.label, x, y - glyphHeight / 2, 14);
}
