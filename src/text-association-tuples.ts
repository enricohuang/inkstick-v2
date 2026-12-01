import type { SourceLocation } from './diagnostics.js';
import { attachmentArrow, attachmentArrowEnd, classArrowStart, classRelationship, graphicalRelationship } from './text-class-edges.js';
import { readInlineDisplay } from './text-display.js';
import { readGraphArrowOptions } from './text-graph-arrow-options.js';
import { compactDirection, compactDirectionPrefix } from './text-qualified-association.js';
import { sourceIdentity } from './text-source.js';

const name = String.raw`(?:"(?:\\.|[^"\\])*"|(?:::)?[^\s,():]+(?:::[^\s,():]+)*)`;
const prefixes = compactDirectionPrefix.replace(/[a-z]/g, letter => `[${letter}${letter.toUpperCase()}]`);
const optionBlock = String.raw`\[[^\[\]]*\]`;
const headed = String.raw`(?<start>${classArrowStart})(?:(?:(?<direction>[A-Za-z]+)(?<after>${optionBlock})?|(?<before>${optionBlock})(?<optionDirection>[A-Za-z]+))(?<end>${attachmentArrowEnd})\s*|(?<glued>${prefixes})(?=[\p{L}\p{N}_]|::))`;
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
  const shaftAt = origin(parts.arrow ? 'arrow' : 'start');
  const inShaft = (offset: number): SourceLocation => ({ ...shaftAt, column: shaftAt.column + offset });
  const raw = parts.arrow ?? parts.start! + (parts.before ?? '') + (parts.direction ?? parts.optionDirection ?? '') + (parts.after ?? '') + (parts.end ?? '');
  // PlantUML Class, “Bracketed relations (linking or arrow) style”.
  // Validate the expression and preserve the opening bracket's origin.
  // Native tethers keep their base pen even when the options are valid.
  // https://plantuml.com/class-diagram
  const options = readGraphArrowOptions(raw, 'description');
  if (options && 'code' in options) return { issue: {
    at: inShaft(options.offset), code: options.code, message: options.message, hint: options.hint,
  } };
  const direction = parts.direction ?? parts.optionDirection ?? parts.glued;
  const directionAt = direction === undefined ? undefined : origin(parts.glued ? 'glued' : parts.optionDirection ? 'optionDirection' : 'direction');
  if (directionAt && !compactDirection(direction!)) return { issue: {
    at: directionAt, endLocation: { ...directionAt, column: directionAt.column + direction!.length },
    message: `Unknown relationship direction ${JSON.stringify(direction)}.`,
    hint: 'Use left/right/up/down, their first letter, or le/ri/do.', expected: ['relationship direction'],
  } };
  const label = parts.label === undefined ? undefined : readInlineDisplay(parts.label, origin('label'));
  // Deployment “Type of arrow head” and “Type of '0' arrow” supply the
  // glyph spellings. The tether always runs from the relationship to its
  // box, so a left-facing glyph keeps its written end.
  // https://plantuml.com/deployment-diagram
  const shaft = parts.arrow ? (options?.shape ?? raw) : parts.start! + (parts.end ?? '');
  const { length, dotted, endNotation, navigation, interfaces } = graphicalRelationship(shaft, classRelationship(shaft));
  const presentation = { ...(endNotation && { endNotation }), ...(navigation && { navigation }), ...(interfaces && { interfaces }) };
  return { left: reference('left'), right: reference('right'), shaftAt,
    length, dotted, presentation, box: reference('box'), label, directionAt, gluedDirection: parts.glued !== undefined,
    optionsAt: options ? inShaft(raw.indexOf('[')) : undefined };
}
