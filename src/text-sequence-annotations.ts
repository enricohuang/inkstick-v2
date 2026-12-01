import type { Hyperlink } from './hyperlinks.js';
import type { BackgroundPaint, SequenceNote } from './model.js';
import { readSourceHyperlink } from './text-hyperlinks.js';
import { readSequenceParticipant, type SequenceParticipantToken } from './text-sequence-names.js';
import { readSequenceBackground } from './text-sequence-paints.js';

const reference = /^ref\s+over(?=$|\s)\s*/i;
const note = /^(\/\s*)?(note|hnote|rnote)\s+(over|across|left|right)(?=$|[^\p{L}\p{N}_])\s*/iu;
const endAnnotation = /^end\s*(ref|note|hnote|rnote)$/i;

interface AnnotationHeader {
  participants: SequenceParticipantToken[];
  caption?: { text: string; column: number };
  link?: { value: Hyperlink; column: number };
}
interface ReferenceHeader extends AnnotationHeader {
  type: 'reference';
  extraLinks?: number[];
}
interface NoteHeader extends AnnotationHeader {
  type: 'note';
  shape?: SequenceNote['shape'];
  position?: 'across' | 'left' | 'right';
  aligned?: true;
  styleClass?: { value: string; column: number };
  background?: { value: BackgroundPaint; column: number };
}
export type SequenceAnnotationHeader = ReferenceHeader | NoteHeader;

interface AnnotationFailure {
  column: number;
  message: string;
  hint: string;
  code?: string;
}

const linkHints: Readonly<Record<string, string>> = {
  'Too many opening hyperlink brackets.': 'Use [[URL]].',
  'Unclosed hyperlink.': 'Close this link with ]].',
  'Unclosed quoted link target.': 'Close the quoted URL before its tooltip and label.',
  'Unexpected text after a quoted link target.': 'Separate the display label with whitespace; put URL braces inside the quotes.',
};

function skipSpace(line: string, column: number): number {
  while (column < line.length && /\s/.test(line[column]!)) column++;
  return column;
}

function readParticipants(line: string, column: number, side = false):
  { participants: SequenceParticipantToken[]; column: number } | AnnotationFailure {
  const participants: SequenceParticipantToken[] = [];
  for (;;) {
    const participant = readSequenceParticipant(line, skipSpace(line, column), side);
    if ('message' in participant) return participant;
    participants.push(participant);
    column = skipSpace(line, participant.end);
    if (side || line[column] !== ',') break;
    column++;
  }
  return { participants, column };
}

function readAnnotationLink(line: string, column: number): { value: Hyperlink; column: number; end: number } | AnnotationFailure {
  const parsed = readSourceHyperlink(line, column, offset => ({ line: 1, column: offset + 1 }));
  if ('issue' in parsed) {
    const { location, message, hint, code } = parsed.issue;
    return { column: location.column - 1, message, hint: linkHints[message] ?? hint, code };
  }
  return { value: parsed.link, column, end: skipSpace(line, parsed.end) };
}

function finishHeader(line: string, column: number, header: SequenceAnnotationHeader): SequenceAnnotationHeader | AnnotationFailure {
  if (line[column] === ':') {
    column = skipSpace(line, column + 1);
    header.caption = { text: line.slice(column), column };
    return header;
  }
  if (column < line.length) return {
    column, message: `Unexpected text ${JSON.stringify(line.slice(column))}.`,
    hint: 'Remove trailing fields; this statement only accepts the documented syntax.',
  };
  return header;
}

/** PlantUML Sequence, “Reference”, https://plantuml.com/sequence-diagram.
 * UML 2.5.1 §§17.7.3 and 17.7.4 place an InteractionUse over its
 * authored Lifelines. The whole-frame URL follows the participant list.
 * https://plantuml.com/link */
function readReferenceHeader(line: string): SequenceAnnotationHeader | AnnotationFailure | undefined {
  const opening = reference.exec(line);
  if (!opening) return;
  const found = readParticipants(line, opening[0].length);
  if ('message' in found) return found;
  let { column } = found;
  const header: ReferenceHeader = { type: 'reference', participants: found.participants };
  while (line.startsWith('[[', column)) {
    const parsed = readAnnotationLink(line, column);
    if ('message' in parsed) return parsed;
    if (header.link) (header.extraLinks ??= []).push(column);
    else header.link = { value: parsed.value, column };
    column = parsed.end;
  }
  if (line[column] === '#') return {
    column, message: 'Reference headers do not accept inline colors.',
    hint: 'Use CSS reference/referenceHeader colors or canonical style/headerStyle.',
  };
  return finishHeader(line, column, header);
}

/** PlantUML Sequence, "Notes on messages", "Some other notes", "Changing notes shape",
 * "Note over all participants [across]" and "Several notes aligned
 * at the same level" define the header and block forms.
 * https://plantuml.com/sequence-diagram
 * "Using Hyperlinks", "Links in notes" places one whole-note URL in
 * the header while the caption keeps its own inline syntax.
 * https://plantuml.com/link */
function readNoteHeader(line: string): SequenceAnnotationHeader | AnnotationFailure | undefined {
  const opening = note.exec(line);
  if (!opening) return;
  const placement = opening[3]!.toLowerCase() as NonNullable<SequenceNote['position']>;
  const side = placement === 'left' || placement === 'right';
  const keyword = opening[2]!.toLowerCase();
  let bodyStart = opening[0].length;
  const of = side ? /^of\s+/i.exec(line.slice(bodyStart)) : undefined;
  if (of) bodyStart += of[0].length;
  const implicit = side && !of && (bodyStart === line.length || /^(?::|#|<<|\[\[)/.test(line.slice(bodyStart)));
  const found = placement === 'across' || implicit ? { participants: [], column: bodyStart } : readParticipants(line, bodyStart, side);
  if ('message' in found) return found;
  const shape = keyword === 'hnote' ? 'hexagon' : keyword === 'rnote' ? 'rectangle' : undefined;
  const header: NoteHeader = {
    type: 'note', participants: found.participants,
    ...(shape && { shape }), ...(placement !== 'over' && { position: placement }), ...(opening[1] && { aligned: true }),
  };
  let { column } = found;
  // PlantUML Sequence, “Notes on messages”, and Style, “Adding user
  // defined style targets”, place the hidden qualifier before the
  // hyperlink and paint. The first colon still opens the caption.
  // https://plantuml.com/sequence-diagram
  // https://plantuml.com/style-evolution
  if (line.startsWith('<<', column)) {
    const qualifier = /^<<([^<>]+)>>/.exec(line.slice(column));
    const value = qualifier?.[1]?.trim();
    if (!qualifier || !value) return {
      column, message: 'A note style qualifier needs a nonempty name and closing >>.',
      hint: 'Write <<name>> before the optional link or color.',
    };
    header.styleClass = { value, column };
    column = skipSpace(line, column + qualifier[0].length);
  }
  if (line.startsWith('[[', column)) {
    const parsed = readAnnotationLink(line, column);
    if ('message' in parsed) return parsed;
    header.link = { value: parsed.value, column };
    column = parsed.end;
  }
  const token = /^#[^\s:]*/.exec(line.slice(column))?.[0];
  if (token) {
    const parsed = readSequenceBackground(token, column);
    if ('code' in parsed) return parsed;
    header.background = { value: parsed.paint, column };
    column = skipSpace(line, column + token.length);
  }
  return finishHeader(line, column, header);
}

export function readSequenceAnnotationHeader(line: string) {
  return readReferenceHeader(line) ?? readNoteHeader(line);
}

export function closesSequenceAnnotation(line: string, header: SequenceAnnotationHeader): boolean {
  const token = endAnnotation.exec(line.trim())?.[1]?.toLowerCase();
  if (header.type === 'reference') return token === 'ref';
  return token === 'note' || (header.shape === 'hexagon' && token === 'hnote') ||
    (header.shape === 'rectangle' && token === 'rnote');
}
