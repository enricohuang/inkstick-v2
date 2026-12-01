import type { Diagnostic, SourceLocation } from './diagnostics.js';
import { attachmentArrow, attachmentArrowEnd, classArrowStart, classRelationship, graphicalRelationship } from './text-class-edges.js';
import { readInlineDisplay } from './text-display.js';
import { readGraphArrowOptions } from './text-graph-arrow-options.js';
import { readLinkStyleClasses } from './text-link-style-classes.js';
import { compactDirection, compactDirectionPrefix } from './text-qualified-association.js';
import { readRelationshipPaint } from './text-relationship-paint.js';
import { sourceIdentity } from './text-source.js';

const quoted = String.raw`"(?:\\.|[^"\\])*"`;
const name = String.raw`(?:${quoted}|(?:::)?[^\s,():]+(?:::[^\s,():]+)*)`;
const boxSegment = String.raw`(?:(?!<<|\[\[)[^\s,():#])+`;
const boxName = String.raw`(?:${quoted}|(?:::)?${boxSegment}(?:::${boxSegment})*)`;
const prefixes = compactDirectionPrefix.replace(/[a-z]/g, letter => `[${letter}${letter.toUpperCase()}]`);
const optionBlock = String.raw`\[[^\[\]]*\]`;
const headed = String.raw`(?<start>${classArrowStart})(?:(?:(?<direction>[A-Za-z]+)(?<after>${optionBlock})?|(?<before>${optionBlock})(?<optionDirection>[A-Za-z]+))(?<end>${attachmentArrowEnd})\s*|(?<glued>${prefixes})(?=[\p{L}\p{N}_]|::))`;
const tuple = new RegExp(String.raw`^\(\s*(?<left>${name})\s*,\s*(?<right>${name})\s*\)\s+(?:${headed}|(?<arrow>${attachmentArrow})\s*)(?<box>${boxName})`, 'du');

interface AttachmentIssue {
  at: SourceLocation;
  endLocation?: SourceLocation;
  code?: 'text-syntax' | 'text-unsupported';
  expected?: string[];
  message: string;
  hint: string;
}
type AttachmentTail = { label?: ReturnType<typeof readInlineDisplay>; warnings: Diagnostic[] } | { issue: AttachmentIssue };

/** PlantUML Class, “Change relation (linking or arrow) color and style
 * (inline style)”, and CSS-like style, “Adding user defined style targets”.
 * Keep the paint property's colon inside its token. A bare color can
 * instead touch the caption colon. Tuple suffixes leave the base pen intact.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/style-evolution */
function readAttachmentTail(source: string, start: number, at: (offset: number) => SourceLocation): AttachmentTail {
  const skip = (offset: number) => source.length - source.slice(offset).trimStart().length;
  let cursor = skip(start);
  const warnings: Diagnostic[] = [];
  let paintAt: SourceLocation | undefined;
  if (source[cursor] === '#') {
    const tail = source.slice(cursor);
    const touchingCaption = /^#([a-z0-9]+):/i.exec(tail);
    const caption = touchingCaption && !['line', 'text', 'back', 'header'].includes(touchingCaption[1]!.toLowerCase());
    const token = caption ? touchingCaption[0].slice(0, -1) : /^\S+/.exec(tail)![0];
    if (caption && !tail.slice(token.length + 1).trim()) return { issue: {
      at: at(cursor + token.length + 1), message: 'A compact paint caption needs text after :.',
      hint: 'Add the relationship caption, or omit its colon to apply paint without a caption.',
    } };
    paintAt = at(cursor);
    const paint = readRelationshipPaint(token, paintAt);
    if ('issue' in paint) return { issue: { ...paint.issue, at: paint.issue.location } };
    for (const warning of paint.warnings) warnings.push({
      severity: 'warning', code: 'text-relationship-paint-noop', path: '$', ...warning,
    });
    cursor = skip(cursor + token.length);
  }
  const groups = readLinkStyleClasses(source, cursor);
  if ('message' in groups) return { issue: { ...groups, at: at(groups.offset) } };
  if (groups.names.length) warnings.push({
    severity: 'warning', code: 'text-attachment-style-noop', path: '$', location: at(groups.offsets[0]!),
    message: 'Relationship style groups have no native effect on this association tether.',
    hint: 'Use global arrow settings or canonical associationAttachment.style.',
  });
  if (paintAt) warnings.push({
    severity: 'warning', code: 'text-attachment-style-noop', path: '$', location: paintAt,
    message: 'Trailing relationship paint has no native effect on an association tether.',
    hint: 'Use global arrow settings or associationAttachment.style in canonical JSON/builders.',
  });
  cursor = groups.end;
  if (source[cursor] === ':') {
    const label = skip(cursor + 1);
    return { label: readInlineDisplay(source.slice(label), at(label)), warnings };
  }
  if (cursor < source.length) return { issue: {
    at: at(cursor), message: `Unexpected text ${JSON.stringify(source.slice(cursor))}.`,
    hint: 'Use an optional : caption at the end of the attachment.',
  } };
  return { warnings };
}

/** PlantUML Class, “Association classes”. The space after the closing
 * parenthesis identifies an attachment. The shaft can touch the box,
 * consuming a direction abbreviation from a bare name. An attachment
 * direction is a native no-op and cannot set a canonical rank.
 * https://plantuml.com/class-diagram */
export function readAssociationTuple(source: string, location: SourceLocation) {
  const match = tuple.exec(source);
  if (!match) return;
  const parts = match.groups!;
  const at = (offset: number): SourceLocation => ({ ...location, column: location.column + offset });
  const origin = (part: string): SourceLocation => at(match.indices!.groups![part]![0]);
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
  const tail = readAttachmentTail(source, match[0].length, at);
  if ('issue' in tail) return { issue: tail.issue };
  // Deployment “Type of arrow head” and “Type of '0' arrow” supply the
  // glyph spellings. The tether always runs from the relationship to its
  // box, so a left-facing glyph keeps its written end.
  // https://plantuml.com/deployment-diagram
  const shaft = parts.arrow ? (options?.shape ?? raw) : parts.start! + (parts.end ?? '');
  const { length, dotted, endNotation, navigation, interfaces } = graphicalRelationship(shaft, classRelationship(shaft));
  const presentation = { ...(endNotation && { endNotation }), ...(navigation && { navigation }), ...(interfaces && { interfaces }) };
  return { left: reference('left'), right: reference('right'), shaftAt,
    length, dotted, presentation, box: reference('box'), label: tail.label, directionAt, gluedDirection: parts.glued !== undefined,
    optionsAt: options ? inShaft(raw.indexOf('[')) : undefined, warnings: tail.warnings };
}
