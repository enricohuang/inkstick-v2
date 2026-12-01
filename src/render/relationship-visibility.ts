import { visibilitySymbols } from '../members.js';
import type { RelationshipLabelPresentation, TextFormat, Visibility, VisibilityIcons } from '../model.js';
import { escapeRichLiteral } from '../rich-text.js';
import { visibilityGlyph } from './visibility-glyph.js';

/** UML 2.5.1 §7.8.24 defines VisibilityKind. The PlantUML Class
 * caption convention uses a filled glyph beside a relationship's text.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/class-diagram */
export function relationshipGlyph(presentation: RelationshipLabelPresentation, defaults?: VisibilityIcons) {
  const { visibility, visibilityIcons, visibilityIconStyle } = presentation;
  return visibilityGlyph(visibility, true, { 'data-relationship-visibility': visibility }, defaults, visibilityIcons, visibilityIconStyle);
}

export function visibilityCaption(label: string | undefined, visibility: Visibility, format?: TextFormat): string {
  // The printed private mark is a minus sign. Compact source uses an
  // ASCII hyphen and the other symbols keep their authored character.
  const symbol = visibility === 'private' ? '−' : visibilitySymbols[visibility];
  const prefix = format === 'creole' ? escapeRichLiteral(symbol) : symbol;
  return label ? prefix + ' ' + label : prefix;
}
