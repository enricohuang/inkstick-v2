import type { SourceLocation } from './diagnostics.js';
import type { BackgroundPaint, Hyperlink, NoteAttachment } from './model.js';
import { backgroundValue } from './text-colors.js';
import { matchDisplaySyntax, readInlineDisplay } from './text-display.js';
import { opensClassifierMembers } from './text-source.js';
import { readSourceHyperlink } from './text-hyperlinks.js';

const quoted = /^note\s+("(?:[^"\\]|\\.)*")\s+as\s+([A-Za-z_][\w-]*)(?=\s|$)(.*)$/di;
const block = /^note\s+as\s+([A-Za-z_][\w-]*)(?=\s|$)(.*)$/di;
const positioned = /^(?:(floating)\s+)?note\s+(left|right|top|bottom)(?=\s|:|$)/di;
const link = /^(?:(floating)\s+)?note\s+(?:(left|right|top|bottom)\s+)?on\s+link(?=\s|:|$)/;
const targetAtom = /^(?:"(?:[^"\\]|\\.)*"|\[[^\]\r\n]+\]|\([^()\r\n]+\)|:[^:\r\n]+:|[\p{L}_][\p{L}\p{N}_.-]*(?:::[\p{L}\p{N}_.-]+)*)/u;
const targetPrefix = /^of(?=\s|$)/;
const closing = /^end\s*note$/i;

export function graphNoteOpening(value: string): 'line' | 'block' | undefined {
  if (block.test(value)) return 'block';
  if (matchDisplaySyntax(quoted, value)) return 'line';
}

export const closesGraphNote = (value: string): boolean => closing.test(value);

type Caption = ReturnType<typeof readInlineDisplay>;
type Located<T> = { value: T; at: SourceLocation };

type NoteIdentity = { alias: Located<string> }
  | { position: NoteAttachment['position']; target?: Located<string>; relationship?: true };

interface NoteCaption {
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
export function readGraphNote(lines: readonly string[], index: number, value: string, at: SourceLocation):
  (NoteCaption & NoteIdentity) | { issue: NoteFailure } | undefined {
  const inline = matchDisplaySyntax(quoted, value);
  const named = inline ?? block.exec(value);
  const relation = named ? null : link.exec(value);
  const side = named || relation ? null : positioned.exec(value);
  if (!named && !side && !relation) return;
  const column = (offset: number): SourceLocation => ({ ...at, column: at.column + offset });
  const refuse = (message: string, hint: string, offset = 0) => ({ issue: { message, hint, at: column(offset) } });
  if (side?.[1] || relation?.[1]) return refuse('The floating keyword is invalid for structural note declarations.',
    'Use an ordinary positioned note in compact graph source. Canonical attachment.floating omits the leader.');
  let cursor: number;
  let identity: NoteIdentity;
  if (named) {
    const nameAt = inline ? 2 : 1;
    identity = { alias: { value: named[nameAt]!, at: column(named.indices![nameAt]![0]) } };
    cursor = named.indices![nameAt + 1]![0];
  } else if (relation) {
    cursor = relation[0].length;
    identity = { position: (relation[2] ?? 'right') as NoteAttachment['position'], relationship: true };
  } else {
    cursor = side![0].length;
    const tail = value.slice(cursor).trimStart();
    const prefix = targetPrefix.exec(tail)?.[0];
    let target: Located<string> | undefined;
    if (prefix) {
      const rest = tail.slice(prefix.length).trimStart();
      cursor = value.length - rest.length;
      const token = targetAtom.exec(rest)?.[0];
      if (!token) return refuse('Expected a note target after of.', 'Write note right of a known element alias.', cursor);
      const name = token[0] === '"' ? readInlineDisplay(token, column(cursor), true, 'name').text
        : /^[\[(:]/.test(token) ? token.slice(1, -1) : token;
      target = { value: name, at: column(cursor) };
      cursor += token.length;
    }
    identity = { position: side![2]!.toLowerCase() as NoteAttachment['position'], ...(target && { target }) };
  }
  const rows: Caption[] = [];
  const note: NoteCaption = { caption: '', rows, end: index,
    captionAt: column(inline ? inline.indices![1]![0] : value.length + 1) };
  for (;;) {
    const tail = value.slice(cursor).trimStart();
    if (!tail) break;
    cursor = value.length - tail.length;
    if (tail.startsWith(':') && !inline) {
      if ('alias' in identity) return refuse('A note as alias requires a multiline body.',
        'Put the note body on following lines and close it with end note.', cursor);
      const caption = tail.slice(1).trimStart();
      const captionAt = column(value.length - caption.length);
      const display = readInlineDisplay(caption, captionAt);
      return { ...identity, ...note, caption: display.text, captionAt, rows: [display] };
    }
    const paint = /^#[^\s:<>\[\]]+/.exec(tail)?.[0];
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
  return { ...identity, ...note };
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
    } else if (block.test(value) || (link.test(value) || positioned.test(value)) &&
      !value.replace(/"(?:[^"\\]|\\.)*"|\[\[[\s\S]*?\]\]|::|:[^:\s]+:(?=\s|$)/g, '').includes(':')) note = true;
    else members = opensClassifierMembers(value);
    return raw;
  });
}
