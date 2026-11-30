import { colorHex } from './colors.js';
import type { Diagnostic, SourceLocation } from './diagnostics.js';
import { withSourceContext } from './diagnostics.js';
import type { NoteAttachment, Style } from './model.js';
import { PaintError, parseBackgroundPaint } from './paint.js';
import { readDisplayBody, readInlineDisplay, type InlineDisplay } from './text-display.js';

export const classicWorkflowNoteWord = /^note(?=\s|$)/i;
const classicNoteHeader = /^note\s+(left|right|top|bottom)(?:\s+(#[^\s:]+))?(?:\s*(:))?/di;
const noteLead = /^(floating\s+)?note(?=\s|:|$)/i;
const sideWord = /^(left|right|top|bottom)(?=\s|:|$)/i;
const color = String.raw`[a-z0-9]+(?:[-|/\\][a-z0-9]+)?`;
const notePaint = new RegExp(String.raw`^#${color}(?:;(?:back|header|text|line(?:\.(?:bold|dashed|dotted))?)(?::${color})?)*`, 'i');
const tag = /^\$[^\s:<>#]+/;
export const workflowNoteCloser = /^end\s*note$/i;
export const workflowNoteWord = (text: string): boolean => noteLead.test(text);

type NoteSide = 'left' | 'right';
interface Token { value: string; offset: number }
interface Issue { message: string; hint: string; offset: number; code?: string }
interface Heading {
  offset: number;
  floating: boolean;
  side?: NoteSide;
  paint?: Token;
  classes: Token[];
  tags: Token[];
}

/** PlantUML Activity, “Notes”, supplies inline and multiline bodies.
 * A caption delimiter belongs to the note only after the complete
 * presentation prefix. Colons inside paint clauses and qualifiers
 * stay part of the prefix. Ordering was checked against v1.2026.8.
 * https://plantuml.com/activity-diagram-beta#f4c6f851b00d5518
 * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
function noteHeading(value: string): Heading | Issue | undefined {
  const lead = noteLead.exec(value);
  if (!lead) return;
  let offset = lead[0].length;
  const skipSpaces = () => { offset += value.slice(offset).length - value.slice(offset).trimStart().length; };
  skipSpaces();
  const side = sideWord.exec(value.slice(offset))?.[1]?.toLowerCase();
  if (side === 'top' || side === 'bottom') return { offset, code: 'text-unsupported',
    message: 'Activity text uses left and right note sides.',
    hint: 'Use note left/right in text, or a canonical attachment with top or bottom placement.' };
  if (side) {
    offset += side.length;
    skipSpaces();
  }
  const heading: Heading = { offset, side: side as NoteSide | undefined, floating: Boolean(lead[1]), classes: [], tags: [] };
  const refuse = (message: string, hint: string): Issue => ({ offset, message, hint });
  while (offset < value.length && value[offset] !== ':') {
    if (value[offset] === '#') {
      if (heading.paint) return refuse('An Activity note has one background paint.', 'Keep one background token.');
      const paint = notePaint.exec(value.slice(offset))?.[0];
      if (!paint) return refuse('Expected a note background color.', 'Use a named color, a hex value or two color stops.');
      heading.paint = { value: paint, offset };
      offset += paint.length;
    } else if (value[offset] === '$' && !heading.classes.length) {
      const name = tag.exec(value.slice(offset))?.[0];
      if (!name) return refuse('Expected a note tag name.', 'Use a nonempty name after $.');
      heading.tags.push({ value: name, offset });
      offset += name.length;
    } else if (value.startsWith('<<', offset)) {
      const end = value.indexOf('>>', offset + 2);
      if (end < 0) return refuse('Unclosed Activity note style qualifier.', 'Close the qualifier with >>.');
      const name = value.slice(offset + 2, end).trim();
      if (!name || /[<>]/.test(name)) return refuse('A note style qualifier needs a nonempty name.', 'Use <<review>> to select a note style.');
      heading.classes.push({ value: name, offset });
      offset = end + 2;
    } else break;
    skipSpaces();
  }
  heading.offset = offset;
  return heading;
}

export function workflowNoteBlock(value: string): boolean {
  const heading = noteHeading(value);
  return Boolean(heading && !('message' in heading) && heading.offset === value.length);
}

interface Presentation {
  style?: Style;
  origins?: Record<string, SourceLocation>;
  styleClass?: Token;
  warnings: Issue[];
}

interface WorkflowNote extends Presentation {
  end: number;
  floating: boolean;
  side?: NoteSide;
  caption: string;
  rows: InlineDisplay[];
}

function notePresentation(heading: Heading, inline: boolean, at: (offset: number) => SourceLocation): Presentation | Issue {
  const { paint, tags, classes } = heading;
  const warnings: Issue[] = [
    ...tags.map(({ offset }) => ({ offset, message: 'Activity note tags have no style effect.',
      hint: 'Use <<review>> with a matching note style rule.' })),
    ...classes.slice(1).map(({ offset }) => ({ offset, message: 'Only the first Activity note qualifier selects its style.',
      hint: 'Use one qualifier in the source header.' })),
  ];
  const result: Presentation = { warnings, styleClass: classes[0] };
  if (!paint) return result;
  const decorations = [...tags, ...classes];
  const refuse = (message: string, hint: string): Issue => ({ offset: paint.offset, message, hint });
  if (inline && decorations.some(token => token.offset < paint.offset))
    return refuse('Inline Activity note paint precedes the style qualifiers.', 'Write note right #aqua <<review>>: Caption.');
  if (!inline && decorations.some(token => token.offset > paint.offset))
    return refuse('Multiline Activity note paint follows the style qualifiers.', 'Write note right <<review>> #aqua before the note body.');
  if (inline && !decorations.length && paint.value.includes(';'))
    return refuse('Inline Activity note paint clauses require a qualifier.', 'Add <<review>> after the paint or put the body on following lines.');

  const style: Style = { fill: 'solid' };
  const origins: Record<string, SourceLocation> = {};
  let offset = paint.offset + 1;
  for (const [index, clause] of paint.value.slice(1).split(';').entries()) {
    const start = offset;
    offset += clause.length + 1;
    const delimiter = clause.indexOf(':');
    const role = index === 0 ? 'back' : clause.slice(0, delimiter === -1 ? undefined : delimiter).toLowerCase();
    if (role === 'header' || role.startsWith('line.')) {
      warnings.push({ offset: start, message: 'This Activity note paint property has no native effect.',
        hint: 'Use a stylesheet or an explicit canonical note style.' });
      continue;
    }
    const token = index === 0 ? clause : clause.slice(delimiter + 1);
    const tokenStart = index === 0 ? start : start + delimiter + 1;
    if (delimiter === -1 && index > 0)
      return { offset: start, message: 'A note paint property needs a color.', hint: 'Use back:COLOR, line:COLOR or text:COLOR.' };
    let background;
    try {
      background = parseBackgroundPaint('#' + token);
    } catch (error) {
      if (!(error instanceof PaintError)) throw error;
      return { offset: tokenStart + error.offset, code: error.unsupported ? 'text-unsupported' : 'text-syntax',
        message: error.message, hint: 'Use one supported color or two gradient stops.' };
    }
    if (!background) return { offset: tokenStart, code: 'text-unsupported',
      message: 'Unknown Activity note color ' + JSON.stringify(token) + '.', hint: 'Use a CSS color or a full hexadecimal value.' };
    const origin = at(tokenStart);
    if (role === 'back') {
      style.background = background;
      origins.background = origin;
    } else if (role === 'line') {
      if (typeof background === 'string') {
        delete style.strokeGradient;
        style.color = colorHex(background)!;
      } else {
        style.strokeGradient = background;
        style.color = background.from;
        origins.strokeGradient = origin;
      }
      origins.color = origin;
    } else {
      style.text = { color: typeof background === 'string' ? colorHex(background)! : background.from };
      origins['text.color'] = origin;
    }
  }
  warnings.sort((a, b) => a.offset - b.offset);
  return { ...result, style, origins };
}

function readWorkflowNoteCaption(
  lines: readonly string[], index: number, value: string, at: SourceLocation, inlineOffset?: number,
) {
  if (inlineOffset !== undefined) {
    const raw = value.slice(inlineOffset), caption = raw.trimStart();
    const location = { ...at, column: at.column + inlineOffset + raw.length - caption.length };
    const display = readInlineDisplay(caption, location, false, 'note-inline');
    return { end: index, caption: display.text, rows: [display] };
  }
  const body: { raw: string; line: number }[] = [];
  for (let end = index + 1; end < lines.length; end++) {
    const raw = lines[end]!;
    if (workflowNoteCloser.test(raw.trim())) {
      const rows = readDisplayBody(body, 'note-body');
      return { end, caption: rows.map(row => row.text).join('\n'), rows };
    }
    if (/^@enduml$/i.test(raw.trim())) break;
    body.push({ raw, line: end + 1 });
  }
}

/** PlantUML legacy Activity “Notes” gives four physical sides. Its
 * caption starts after the side and optional literal background.
 * https://plantuml.com/activity-diagram-legacy#f4c6f851b00d5518 */
export function readClassicWorkflowNote(lines: readonly string[], index: number, value: string, at: SourceLocation) {
  const header = classicNoteHeader.exec(value);
  if (!header || (!header[3] && header[0].length !== value.length)) return withSourceContext({
    severity: 'error', code: 'text-unsupported', path: '$', location: at,
    message: 'This classic Activity note form is outside the supported syntax.',
    hint: 'Use note left, right, top or bottom and add a colon or a body closed by end note.',
  }, lines);
  const text = readWorkflowNoteCaption(lines, index, value, at, header[3] ? header[0].length : undefined);
  if (!text) return withSourceContext({
    severity: 'error', code: 'text-syntax', path: '$', location: at,
    message: 'Unclosed Activity note.', hint: 'Close the note with end note.',
  }, lines);
  const paint = header[2] ? { value: header[2], offset: header.indices![2]![0] } : undefined;
  return { ...text, side: header[1]!.toLowerCase() as NoteAttachment['position'], paint };
}

export function readWorkflowNote(
  lines: readonly string[], index: number, value: string, at: SourceLocation,
): WorkflowNote | Diagnostic | undefined {
  const heading = noteHeading(value);
  if (!heading) return;
  const location = (offset: number) => ({ ...at, column: at.column + offset });
  const fail = ({ message, hint, code, offset }: Issue) =>
    withSourceContext({ severity: 'error', code: code ?? 'text-syntax', path: '$', message, hint, location: location(offset) }, lines);
  if ('message' in heading) return fail(heading);
  const { offset, floating, side } = heading;
  const inline = value[offset] === ':';
  if (!inline && offset !== value.length) return fail({ offset, message: 'Malformed Activity note header.',
    hint: 'Write note left: Caption, or put the body on following lines and close with end note.' });
  const presentation = notePresentation(heading, inline, location);
  if ('message' in presentation) return fail(presentation);
  const caption = readWorkflowNoteCaption(lines, index, value, at, inline ? offset + 1 : undefined);
  if (caption) return { ...presentation, ...caption, floating, side };
  return fail({ offset: 0, message: 'Unclosed Activity note.', hint: 'Close the note with end note.' });
}
