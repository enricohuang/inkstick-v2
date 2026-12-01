import type { SourceLocation } from './diagnostics.js';
import { bareClassArrow, classRelationship, graphicalRelationship } from './text-class-edges.js';
import { readInlineDisplay } from './text-display.js';
import { sourceIdentity } from './text-source.js';

const name = String.raw`(?:"(?:\\.|[^"\\])*"|(?:::)?[^\s,():]+(?:::[^\s,():]+)*)`;
const tuple = new RegExp(String.raw`^\(\s*(${name})\s*,\s*(${name})\s*\)\s+(${bareClassArrow})\s*(${name})(?:\s*:\s*(.*))?$`, 'du');

/** PlantUML Class, “Association classes”. The space after the closing
 * parenthesis identifies an attachment. The operands retain their true
 * columns, including quoted names with an internal comma.
 * https://plantuml.com/class-diagram */
export function readAssociationTuple(source: string, location: SourceLocation) {
  const match = tuple.exec(source);
  if (!match) return;
  const origin = (part: number): SourceLocation => ({ ...location, column: location.column + match.indices![part]![0] });
  const reference = (part: number) => ({ name: sourceIdentity(match[part]!), written: match[part]!, at: origin(part) });
  const label = match[5] === undefined ? undefined : readInlineDisplay(match[5], origin(5));
  // Deployment “Type of arrow head” and “Type of '0' arrow” supply the
  // glyph spellings. The tether always runs from the relationship to its
  // box, so a left-facing glyph keeps its written end.
  // https://plantuml.com/deployment-diagram
  const shaft = match[3]!;
  const { length, dotted, endNotation, navigation, interfaces } = graphicalRelationship(shaft, classRelationship(shaft));
  const presentation = { ...(endNotation && { endNotation }), ...(navigation && { navigation }), ...(interfaces && { interfaces }) };
  return { left: reference(1), right: reference(2), shaftAt: origin(3), length, dotted, presentation, box: reference(4), label };
}
