import type { FrameStyle, Visibility, VisibilityIcons } from '../model.js';
import { mergeStyles } from '../style-merge.js';
import type { DrawingSurface } from './canvas.js';
import { escapeXml } from './text.js';

export interface VisibilityGlyph {
  shape: 'circle' | 'square' | 'diamond' | 'triangle';
  width: number;
  height: number;
  envelope: number;
  style: FrameStyle;
  metadata: Readonly<Record<string, string>>;
}

const swatches = {
  public: { shape: 'circle', color: '#038048', background: '#84be84' },
  private: { shape: 'square', color: '#c82930', background: '#f24d5c' },
  protected: { shape: 'diamond', color: '#b38d22', background: '#ffff44' },
  package: { shape: 'triangle', color: '#1963a0', background: '#4177af' },
} as const;

/** PlantUML Class “Defining visibility” pairs each visibility shape
 * with separate field and method fill. Relationship captions use the
 * filled shape. The envelope carries the entire stroke into layout.
 * https://plantuml.com/class-diagram */
export function visibilityGlyph(visibility: Visibility, filled: boolean, metadata: VisibilityGlyph['metadata'],
  defaults?: VisibilityIcons, local?: VisibilityIcons, paint?: FrameStyle): VisibilityGlyph | undefined {
  const size = local?.size ?? defaults?.size ?? 10;
  if (size === 0) return;
  const { shape, color, background } = swatches[visibility];
  const style = mergeStyles([{ color, background, fill: filled ? 'solid' : 'none', width: 1, roughness: .35 },
    defaults?.styles?.[visibility], local?.styles?.[visibility], paint])!;
  const width = Math.max(1, size - (shape === 'diamond' || shape === 'triangle' ? 2 : 4));
  const height = Math.max(1, size - (shape === 'diamond' ? 2 : 4));
  return { shape, width, height, envelope: Math.max(size, width, height) + (style.width ?? 1), style,
    metadata: { 'data-visibility-icon': visibility, ...metadata } };
}

/** PlantUML Information Engineering, “Entities”, puts the mandatory
 * dot in the same measured row gutter as member visibility artwork.
 * https://plantuml.com/ie-diagram */
export function mandatoryGlyph(size: number, metadata: VisibilityGlyph['metadata'], defaults?: FrameStyle, local?: FrameStyle,
  paint?: FrameStyle): VisibilityGlyph | undefined {
  if (size === 0) return;
  const diameter = Math.max(1, size - 4);
  const style = mergeStyles([{ color: '#000000', background: '#000000', fill: 'solid', width: 1, roughness: .35 }, defaults, local, paint])!;
  return { shape: 'circle', width: diameter, height: diameter, envelope: Math.max(size, diameter) + (style.width ?? 1), style,
    metadata: { 'data-mandatory-icon': 'true', ...metadata } };
}

export function drawVisibilityGlyph(canvas: DrawingSurface, glyph: VisibilityGlyph, x: number, centerY: number, key: string): void {
  const { shape, width, height, envelope, style, metadata } = glyph;
  const centerX = x + envelope / 2;
  const left = centerX - width / 2, right = centerX + width / 2;
  const top = centerY - height / 2, bottom = centerY + height / 2;
  const token = key + ':visibility';
  const attributes = Object.entries(metadata).map(([attribute, value]) => `${attribute}="${escapeXml(value)}"`).join(' ');
  canvas.group(attributes, () => {
    if (shape === 'circle') canvas.ellipse({ x: centerX, y: centerY }, width, height, token, false,
      { fill: style.background, fillStyle: style.fill, outline: style });
    else if (shape === 'square') canvas.rectangle(left, top, width, height, token, false, style);
    else if (shape === 'diamond') canvas.outline([{ x: centerX, y: top }, { x: right, y: centerY },
      { x: centerX, y: bottom }, { x: left, y: centerY }], token, false, style);
    else canvas.outline([{ x: centerX, y: top }, { x: right, y: bottom }, { x: left, y: bottom }], token, false, style);
  });
}
