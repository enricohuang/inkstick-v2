import type { Diagnostic, SourceLocation } from './diagnostics.js';
import { attachmentArrow, attachmentArrowEnd, classArrowStart, classRelationship, graphicalRelationship } from './text-class-edges.js';
import { readInlineDisplay } from './text-display.js';
import { readGraphArrowOptions } from './text-graph-arrow-options.js';
import { readLinkStyleClasses } from './text-link-style-classes.js';
import { compactDirection, compactDirectionPrefix } from './text-qualified-association.js';
import { readRelationshipPaint } from './text-relationship-paint.js';
import { sourceIdentity } from './text-source.js';
import { readStructuralEndCaption } from './text-structural-ends.js';

const quoted = String.raw`"(?:\\.|[^"\\])*"`;
const name = String.raw`(?:${quoted}|(?:::)?[^\s,():]+(?:::[^\s,():]+)*)`;
const boxSegment = String.raw`(?:(?!<<|\[\[)[^\s,():#])+`;
const boxName = String.raw`(?:${quoted}|(?:::)?${boxSegment}(?:::${boxSegment})*)`;
const boxOperand = new RegExp('^' + boxName, 'u');
const pairedRole = new RegExp(String.raw`^(?:${quoted}|[^\s"]+)`, 'u');
const prefixes = compactDirectionPrefix.replace(/[a-z]/g, letter => `[${letter}${letter.toUpperCase()}]`);
const optionBlock = String.raw`\[[^\[\]]*\]`;
const joinedMark = String.raw`(?:\(0?|0|x|\*(?!\*)|\+|@|\^|//|\\\\)`;
const headed = String.raw`(?<start>${classArrowStart})(?:(?:(?<direction>[A-Za-z]+)(?<after>${optionBlock})?|(?<before>${optionBlock})(?<optionDirection>[A-Za-z]+))(?<end>${attachmentArrowEnd})\s*|(?<glued>${prefixes})(?:(?<joined>${joinedMark})\s*|(?=[\p{L}\p{N}_>{*\\]|::)))`;
const tuple = new RegExp(String.raw`^\(\s*(?<left>${name})\s*,\s*(?<right>${name})\s*\)\s+(?:${headed}|(?<arrow>${attachmentArrow})\s*)(?<box>${boxName}|(?<=0)\)${boxName})`, 'du');

interface AttachmentIssue {
  at: SourceLocation;
  endLocation?: SourceLocation;
  code?: 'text-syntax' | 'text-unsupported';
  expected?: string[];
  message: string;
  hint: string;
}
type AttachmentTail = { label?: ReturnType<typeof readInlineDisplay>; warnings: Diagnostic[] } | { issue: AttachmentIssue };
type AttachmentBox = { box: { name: string; written: string; at: SourceLocation }; end: number; ignored?: SourceLocation };
const afterSpaces = (source: string, offset: number) => source.length - source.slice(offset).trimStart().length;

function unexpectedAttachmentTail(source: string, start: number, at: (offset: number) => SourceLocation): AttachmentIssue {
  return { at: at(start), message: `Unexpected text ${JSON.stringify(source.slice(start))}.`,
    hint: 'Use an optional : caption at the end of the attachment.' };
}

/** PlantUML Class, “Role label to associations”. A leading caption can
 * precede an attachment operand. Quoting the sole operand preserves its
 * whole spelling. A slash caption retains a final bare glyph as a target
 * when no separate box follows. The visible tether caption follows `:`.
 * https://plantuml.com/class-diagram#e7c09eecc1d616b2 */
function readAttachmentBox(source: string, start: number, written: string,
  at: (offset: number) => SourceLocation): AttachmentBox | { issue: AttachmentIssue } {
  const operand = (token: string, offset: number, ignored?: SourceLocation): AttachmentBox => ({
    box: { name: sourceIdentity(token), written: token, at: at(offset) }, end: offset + token.length, ignored,
  });
  const initialEnd = start + written.length;
  if (written.startsWith('"')) {
    const paired = source[initialEnd] === '/';
    const afterRole = paired ? initialEnd + 1 + (pairedRole.exec(source.slice(initialEnd + 1))?.[0].length ?? 0) : initialEnd;
    const next = afterSpaces(source, afterRole);
    const target = boxOperand.exec(source.slice(next))?.[0];
    if (paired || target || written === '""') {
      const caption = readStructuralEndCaption(source.slice(start, afterRole), at(start));
      if ('error' in caption) return { issue: { ...caption.error, at: caption.error.location } };
      if (target) return operand(target, next, at(start));
      return { issue: { at: at(next), message: 'Expected an element source name or quoted name.',
        hint: 'Give the attachment a box after its end caption.' } };
    }
  } else if (written.startsWith('/')) {
    // Entire joined tokens participate in this source interpretation,
    // including punctuation that otherwise introduces attachment suffixes.
    const token = /^\S+/u.exec(source.slice(start))![0];
    const tokenEnd = start + token.length;
    const next = afterSpaces(source, tokenEnd);
    const target = boxOperand.exec(source.slice(next))?.[0];
    if (token.length > 1 && target) return operand(target, next, at(start + 1));
    // PlantUML 1.2026.8 leaves punctuation before a trailing hyphen in
    // the suffix after the last name glyph. A separate box already won
    // above, and a quoted slash name is handled in the quote branch.
    if (token.endsWith('-')) {
      const suffix = /[^\p{L}\p{N}_]+$/u.exec(token)!;
      if (suffix.index === 0) return { issue: { at: at(start), message: 'Expected an element source name or quoted name.',
        hint: 'Give the attachment a box after its end caption.' } };
      return { issue: unexpectedAttachmentTail(source, start + suffix.index, at) };
    }
    const final = Array.from(token).at(-1)!;
    if (token.length > final.length + 1 && /^[\p{L}\p{N}_]$/u.test(final))
      return operand(final, tokenEnd - final.length, at(start + 1));
  }
  return operand(written, start);
}

/** PlantUML Class, “Change relation (linking or arrow) color and style
 * (inline style)”, and CSS-like style, “Adding user defined style targets”.
 * Keep the paint property's colon inside its token. A bare color can
 * instead touch the caption colon. Tuple suffixes leave the base pen intact.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/style-evolution */
function readAttachmentTail(source: string, start: number, at: (offset: number) => SourceLocation): AttachmentTail {
  const skip = (offset: number) => afterSpaces(source, offset);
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
  if (cursor < source.length) return { issue: unexpectedAttachmentTail(source, cursor, at) };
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
  const boxSpan = match.indices!.groups!.box!;
  if (parts.glued && !parts.joined && /^[>{*]/.test(parts.box!))
    return { issue: unexpectedAttachmentTail(source, boxSpan[0], at) };
  if (parts.arrow && compactDirection(parts.box!) && /^\(0?\s*$/.test(source.slice(boxSpan[1])))
    return { issue: { at: at(source.length), message: 'Expected an element source name or quoted name.',
      hint: 'Give the attachment a box after its interface mark.' } };
  const joined = match.indices!.groups!.joined;
  // PlantUML 1.2026.8 keeps a joined zero in a bare target after a
  // marked source. A space or quoted target gives the zero its own
  // interface marker. Deployment, “Type of '0' arrow or circle arrow”.
  // https://plantuml.com/deployment-diagram
  const retainZero = parts.joined === '0' && joined?.[1] === boxSpan[0]
    && /^[^-.=~]/.test(parts.start!) && !parts.box!.startsWith('"');
  const boxStart = retainZero ? joined[0] : boxSpan[0];
  const parsedBox = readAttachmentBox(source, boxStart, source.slice(boxStart, boxSpan[1]), at);
  if ('issue' in parsedBox) return parsedBox;
  const tail = readAttachmentTail(source, parsedBox.end, at);
  if ('issue' in tail) return { issue: tail.issue };
  const warnings = tail.warnings;
  if (parsedBox.ignored) warnings.unshift({
    severity: 'warning', code: 'text-attachment-caption-noop', path: '$', location: parsedBox.ignored,
    message: 'This end caption is not displayed on the native association tether.',
    hint: 'Quote the whole box name to preserve a leading slash; put displayed tether text after the colon.',
  });
  // Deployment “Type of arrow head” and “Type of '0' arrow” supply the
  // glyph spellings. The tether always runs from the relationship to its
  // box, so a left-facing glyph keeps its written end.
  // https://plantuml.com/deployment-diagram
  const shaft = parts.arrow ? (options?.shape ?? raw) : parts.start! + (parts.end ?? (retainZero ? '' : parts.joined ?? ''));
  const { length, dotted, endNotation, navigation, interfaces } = graphicalRelationship(shaft, classRelationship(shaft));
  const presentation = { ...(endNotation && { endNotation }), ...(navigation && { navigation }), ...(interfaces && { interfaces }) };
  const interfaceSuffix = Boolean(parts.joined?.startsWith('(') || parts.joined === '0' || parts.box === '0');
  return { left: reference('left'), right: reference('right'), shaftAt,
    length, dotted, presentation, box: parsedBox.box, label: tail.label, directionAt, gluedDirection: parts.glued !== undefined && !interfaceSuffix,
    optionsAt: options ? inShaft(raw.indexOf('[')) : undefined, warnings };
}
