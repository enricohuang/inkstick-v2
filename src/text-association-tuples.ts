import type { SourceLocation } from './diagnostics.js';
import { attachmentArrow, attachmentArrowEnd, classArrowStart, classRelationship, graphicalRelationship } from './text-class-edges.js';
import { readInlineDisplay } from './text-display.js';
import { compactDirection, compactDirectionPrefix } from './text-qualified-association.js';
import { sourceIdentity } from './text-source.js';

const name = String.raw`(?:"(?:\\.|[^"\\])*"|(?:::)?[^\s,():]+(?:::[^\s,():]+)*)`;
const prefixes = compactDirectionPrefix.replace(/[a-z]/g, letter => `[${letter}${letter.toUpperCase()}]`);
const headed = String.raw`(?<start>${classArrowStart})(?:(?<direction>[A-Za-z]+)(?<end>${attachmentArrowEnd})\s*|(?<glued>${prefixes})(?=[\p{L}\p{N}_]|::))`;
const tuple = new RegExp(String.raw`^\(\s*(?<left>${name})\s*,\s*(?<right>${name})\s*\)\s+(?:${headed}|(?<arrow>${attachmentArrow})\s*)(?<box>${name})(?:\s*:\s*(?<label>.*))?$`, 'du');

/** PlantUML Class, “Association classes”. The space after the closing
 * parenthesis identifies an attachment. The shaft can touch the box,
 * consuming a direction abbreviation from a bare name. An attachment
 * direction is a native no-op and cannot set a canonical rank.
 * https://plantuml.com/class-diagram */
export function readAssociationTuple(source: string, location: SourceLocation) {
  const match = tuple.exec(source);
  if (!match) return;
  const parts = match.groups!;
  const origin = (part: string): SourceLocation => ({ ...location, column: location.column + match.indices!.groups![part]![0] });
  const reference = (part: string) => ({ name: sourceIdentity(parts[part]!), written: parts[part]!, at: origin(part) });
  const direction = parts.direction ?? parts.glued;
  const directionAt = direction === undefined ? undefined : origin(parts.glued ? 'glued' : 'direction');
  if (directionAt && !compactDirection(direction!)) return { issue: { token: direction!, at: directionAt } };
  const label = parts.label === undefined ? undefined : readInlineDisplay(parts.label, origin('label'));
  // Deployment “Type of arrow head” and “Type of '0' arrow” supply the
  // glyph spellings. The tether always runs from the relationship to its
  // box, so a left-facing glyph keeps its written end.
  // https://plantuml.com/deployment-diagram
  const shaft = parts.arrow ?? parts.start! + (parts.end ?? '');
  const { length, dotted, endNotation, navigation, interfaces } = graphicalRelationship(shaft, classRelationship(shaft));
  const presentation = { ...(endNotation && { endNotation }), ...(navigation && { navigation }), ...(interfaces && { interfaces }) };
  return { left: reference('left'), right: reference('right'), shaftAt: origin(parts.arrow ? 'arrow' : 'start'),
    length, dotted, presentation, box: reference('box'), label, directionAt, gluedDirection: parts.glued !== undefined };
}
