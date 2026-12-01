import { visibilitySymbols } from '../members.js';
import type { FrameStyle, RelationshipLabelPresentation, TextFormat, Visibility, VisibilityIcons } from '../model.js';
import { escapeRichLiteral } from '../rich-text.js';
import { mergeStyles } from '../style-merge.js';
import type { DrawingSurface } from './canvas.js';

export interface RelationshipGlyph {
  shape: 'circle' | 'square' | 'diamond' | 'triangle';
  width: number;
  height: number;
  envelope: number;
  style: FrameStyle;
  metadata: { 'data-visibility-icon': Visibility; 'data-relationship-visibility': Visibility };
}

const swatches = {
  public: { shape: 'circle', color: '#038048', background: '#84be84' },
  private: { shape: 'square', color: '#c82930', background: '#f24d5c' },
  protected: { shape: 'diamond', color: '#b38d22', background: '#ffff44' },
  package: { shape: 'triangle', color: '#1963a0', background: '#4177af' },
} as const;

/** UML 2.5.1 §7.8.24 defines VisibilityKind. PlantUML Class,
 * “Defining visibility”, associates shapes with the same vocabulary.
 * Reserve the complete glyph stroke and gutter alongside the caption.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/class-diagram */
export function relationshipGlyph(presentation: RelationshipLabelPresentation, defaults?: VisibilityIcons): RelationshipGlyph | undefined {
  const { visibility, visibilityIcons, visibilityIconStyle } = presentation;
  const size = visibilityIcons?.size ?? defaults?.size ?? 10;
  if (size === 0) return;
  const { shape, color, background } = swatches[visibility];
  const style = mergeStyles([{ color, background, fill: 'solid', width: 1, roughness: .35 },
    defaults?.styles?.[visibility], visibilityIcons?.styles?.[visibility], visibilityIconStyle])!;
  const width = Math.max(1, size - (shape === 'diamond' || shape === 'triangle' ? 2 : 4));
  const height = Math.max(1, size - (shape === 'diamond' ? 2 : 4));
  return { shape, width, height, envelope: Math.max(size, width, height) + (style.width ?? 1), style,
    metadata: { 'data-visibility-icon': visibility, 'data-relationship-visibility': visibility } };
}

export function visibilityCaption(label: string | undefined, visibility: Visibility, format?: TextFormat): string {
  // The printed private mark is a minus sign. Compact source uses an
  // ASCII hyphen and the other symbols keep their authored character.
  const symbol = visibility === 'private' ? '−' : visibilitySymbols[visibility];
  const prefix = format === 'creole' ? escapeRichLiteral(symbol) : symbol;
  return label ? prefix + ' ' + label : prefix;
}

export function drawRelationshipGlyph(canvas: DrawingSurface, glyph: RelationshipGlyph, x: number, centerY: number, key: string): void {
  const { shape, width, height, envelope, style, metadata } = glyph;
  const centerX = x + envelope / 2;
  const left = centerX - width / 2, right = centerX + width / 2;
  const top = centerY - height / 2, bottom = centerY + height / 2;
  const token = key + ':visibility';
  const attributes = Object.entries(metadata).map(([attribute, value]) => `${attribute}="${value}"`).join(' ');
  canvas.group(attributes, () => {
    if (shape === 'circle') canvas.ellipse({ x: centerX, y: centerY }, width, height, token, false,
      { fill: style.background, fillStyle: style.fill, outline: style });
    else if (shape === 'square') canvas.rectangle(left, top, width, height, token, false, style);
    else if (shape === 'diamond') canvas.outline([{ x: centerX, y: top }, { x: right, y: centerY },
      { x: centerX, y: bottom }, { x: left, y: centerY }], token, false, style);
    else canvas.outline([{ x: centerX, y: top }, { x: right, y: bottom }, { x: left, y: bottom }], token, false, style);
  });
}
