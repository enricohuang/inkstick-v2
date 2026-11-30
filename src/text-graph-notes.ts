import type { SourceLocation } from './diagnostics.js';
import type { BackgroundPaint, Hyperlink } from './model.js';
import { backgroundValue } from './text-colors.js';
import { matchDisplaySyntax, readInlineDisplay } from './text-display.js';
import { opensClassifierMembers } from './text-source.js';
import { readSourceHyperlink } from './text-hyperlinks.js';

const quoted = /^note\s+("(?:[^"\\]|\\.)*")\s+as\s+([A-Za-z_][\w-]*)(?=\s|$)(.*)$/di;
const block = /^note\s+as\s+([A-Za-z_][\w-]*)(?=\s|$)(.*)$/di;
const closing = /^end\s*note$/i;

export function graphNoteOpening(value: string): 'line' | 'block' | undefined {
  if (block.test(value)) return 'block';
  if (matchDisplaySyntax(quoted, value)) return 'line';
}

export const closesGraphNote = (value: string): boolean => closing.test(value);

type Caption = ReturnType<typeof readInlineDisplay>;
type Located<T> = { value: T; at: SourceLocation };

interface StandaloneNote {
  alias: Located<string>;
  background?: Located<BackgroundPaint>;
  stereotype?: Located<string>;
  link?: Located<Hyperlink>;
  caption: string;
  captionAt: SourceLocation;
  rows: Caption[];
  end: number;
}

type NoteFailure = { message: string; hint: string; at: SourceLocation; code?: 'text-unsupported' };

/** PlantUML Class, “Notes and stereotypes”. The alias belongs to the
 * element scope. A multiline note owns its physical rows through endnote,
 * including rows that spell a graph statement or a page command.
 * https://plantuml.com/class-diagram */
export function readStandaloneGraphNote(lines: readonly string[], index: number, value: string, at: SourceLocation):
  StandaloneNote | { issue: NoteFailure } | undefined {
  const inline = matchDisplaySyntax(quoted, value);
  const match = inline ?? block.exec(value);
  if (!match) return;
  const nameAt = inline ? 2 : 1;
  const column = (offset: number): SourceLocation => ({ ...at, column: at.column + offset });
  const alias = { value: match[nameAt]!, at: column(match.indices![nameAt]![0]) };
  const rows: Caption[] = [];
  const note: StandaloneNote = { alias, caption: '', rows, end: index,
    captionAt: column(inline ? inline.indices![1]![0] : value.length + 1) };
  const refuse = (message: string, hint: string, offset = 0) => ({ issue: { message, hint, at: column(offset) } });
  let cursor = match.indices![nameAt + 1]![0];
  for (;;) {
    const tail = value.slice(cursor).trimStart();
    if (!tail) break;
    cursor = value.length - tail.length;
    if (!inline && tail.startsWith(':')) return refuse('A note as alias requires a multiline body.',
      'Put the note body on following lines and close it with end note.',cursor);
    const paint = /^#[^\s<>\[\]]+/.exec(tail)?.[0];
    const stereotype = /^<<([^<>]+)>>/.exec(tail);
    if (paint && !note.background) {
      const parsed = backgroundValue(paint, false);
      if ('message' in parsed) return { issue: {
        message: 'This background color is not implemented.',
        hint: 'Use a supported color or gradient after the note alias.',
        at: column(cursor + 1 + parsed.offset), code: 'text-unsupported',
      } };
      note.background = { value: parsed.paint, at: column(cursor + 1) };
      cursor += paint.length;
    } else if (stereotype && !note.stereotype) {
      note.stereotype = { value: stereotype[1]!.trim(), at: column(cursor) };
      cursor += stereotype[0].length;
    } else if (tail.startsWith('[[') && !note.link) {
      const parsed = readSourceHyperlink(value, cursor, column);
      if ('issue' in parsed) return { issue: { message: parsed.issue.message, hint: parsed.issue.hint!, at: parsed.issue.location ?? column(cursor) } };
      note.link = { value: parsed.link, at: column(cursor) };
      cursor = parsed.end;
    } else return refuse('Malformed graph note suffix.', 'Supply one background, stereotype or whole-note link after the alias.',cursor);
  }
  if (inline) {
    rows.push(readInlineDisplay(inline[1]!, note.captionAt, true));
  } else {
    let end = index + 1;
    while (end < lines.length && !closing.test(lines[end]!.trim())) {
      const raw = lines[end]!, body = raw.trim();
      if (/^@enduml$/i.test(body)) break;
      rows.push(readInlineDisplay(body, { line: end + 1, column: raw.length - raw.trimStart().length + 1 }));
      end++;
    }
    if (end >= lines.length || !closing.test(lines[end]!.trim()))
      return refuse('Unclosed graph note.', 'Add end note after the literal note body.');
    note.end = end;
  }
  note.caption = rows.map(row => row.text).join('\n');
  return note;
}

export function outsideGraphNoteBodies(lines: readonly string[]): string[] {
  let note = false, members = false;
  return lines.map(raw => {
    const value = raw.trim();
    if (note) {
      if (!closing.test(value) && !/^@enduml$/i.test(value)) return '';
      note = false;
    } else if (members) {
      if (value === '}') members = false;
    } else if (block.test(value)) note = true;
    else members = opensClassifierMembers(value);
    return raw;
  });
}
