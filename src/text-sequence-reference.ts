import type { Hyperlink } from './hyperlinks.js';
import { readSourceHyperlink } from './text-hyperlinks.js';

export const participantIdentifier = '[A-Za-z_][A-Za-z0-9_-]*';
const bareName = new RegExp('^' + participantIdentifier);
const quotedName = /^"((?:[^"\\]|\\.)*)"/;
const reference = /^ref\s+over(?=$|\s)\s*/i;

export interface ReferenceParticipant {
  name: string;
  quoted: boolean;
  column: number;
}

interface ReferenceHeader {
  participants: ReferenceParticipant[];
  caption?: { text: string; column: number };
  link?: { value: Hyperlink; column: number };
  extraLinks?: number[];
}

interface ReferenceFailure {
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

/** PlantUML Sequence, “Reference”, https://plantuml.com/sequence-diagram.
 * UML 2.5.1 §§17.7.3 and 17.7.4 place an InteractionUse over its
 * authored Lifelines. A whole-frame URL follows the participant list
 * using the same clause format as PlantUML “Using Hyperlinks”.
 * https://plantuml.com/link */
export function readReferenceHeader(line: string): ReferenceHeader | ReferenceFailure | undefined {
  const opening = reference.exec(line);
  if (!opening) return;
  const participants: ReferenceParticipant[] = [];
  let column = opening[0].length;
  const skipSpace = () => {
    while (column < line.length && /\s/.test(line[column]!)) column++;
  };
  for (;;) {
    skipSpace();
    const quoted = line[column] === '"';
    const parsed = (quoted ? quotedName : bareName).exec(line.slice(column));
    const name = quoted ? parsed?.[1]?.replace(/\\(["\\])/g, '$1') : parsed?.[0];
    if (!name) return {
      column, message: 'Expected a participant ID or a double-quoted name.',
      hint: 'Use a stable ID such as service, or a quoted display name such as "Payment API".',
    };
    participants.push({ name, column, quoted });
    column += parsed![0].length;
    skipSpace();
    if (line[column] !== ',') break;
    column++;
  }
  const header: ReferenceHeader = { participants };
  while (line.startsWith('[[', column)) {
    const parsed = readSourceHyperlink(line, column, offset => ({ line: 1, column: offset + 1 }));
    if ('issue' in parsed) {
      const { location, message, hint, code } = parsed.issue;
      return { column: location.column - 1, message, hint: linkHints[message] ?? hint, code };
    }
    if (header.link) (header.extraLinks ??= []).push(column);
    else header.link = { value: parsed.link, column };
    column = parsed.end;
    skipSpace();
  }
  if (line[column] === '#') return {
    column, message: 'Reference headers do not accept inline colors.',
    hint: 'Use CSS reference/referenceHeader colors or canonical style/headerStyle.',
  };
  if (line[column] === ':') {
    column++;
    skipSpace();
    header.caption = { text: line.slice(column), column };
    return header;
  }
  if (column < line.length) return {
    column, message: `Unexpected text ${JSON.stringify(line.slice(column))}.`,
    hint: 'Remove trailing fields; this statement only accepts the documented syntax.',
  };
  return header;
}

export function closingReference(line: string): boolean {
  return /^end\s*ref$/i.test(line.trim());
}

/** Keep passive caption rows out of diagram-family and page detection. */
export function outsideReferenceBodies(lines: readonly string[]): string[] {
  let open = false;
  return lines.map(line => {
    if (open) {
      if (closingReference(line)) open = false;
      return '';
    }
    const header = readReferenceHeader(line.trim());
    if (header && 'participants' in header && !header.caption) open = true;
    return line;
  });
}
