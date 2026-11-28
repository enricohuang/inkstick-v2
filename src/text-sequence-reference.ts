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
}

interface ReferenceFailure {
  column: number;
  message: string;
  hint: string;
}

/** PlantUML Sequence, “Reference”, https://plantuml.com/sequence-diagram.
 * An InteractionUse caption is a passive frame over its authored Lifelines
 * (OMG UML 2.5.1 §§17.7.3 and 17.7.4). */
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
  if (line[column] === ':') {
    column++;
    skipSpace();
    return { participants, caption: { text: line.slice(column).replace(/\\n/g, '\n'), column } };
  }
  if (column < line.length) return {
    column, message: `Unexpected text ${JSON.stringify(line.slice(column))}.`,
    hint: 'Remove trailing fields; this statement only accepts the documented syntax.',
  };
  return { participants };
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
