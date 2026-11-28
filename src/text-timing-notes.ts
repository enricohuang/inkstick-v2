import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { TimingInput } from './model.js';
import type { SourceMap } from './text-source.js';
import { structuralDisplay } from './text-structural-ends.js';
import { timingTrackReference } from './text-timing-coordinates.js';
import { isTimingPaintProperty } from './text-timing-paints.js';

type SourceNote = NonNullable<TimingInput['notes']>[number];
type Display = ReturnType<typeof structuralDisplay>;
type NoteResult = {
  note: SourceNote;
  rows: SourceLocation[];
  next: number;
  warning?: Omit<Diagnostic, 'path'>;
} | { message: string; hint: string; column: number };

const header = new RegExp('^note\\s+(top|bottom)\\s+of\\s+(' + timingTrackReference + ')(.*)$', 'diu');
const prefix = /^note\s+(?:top|bottom)\s+of\s+/i;
const endNote = /^end\s*note$/i;

export const closesTimingNote = (value: string) => endNote.test(value);

export function opensTimingNote(value: string): boolean {
  const match = header.exec(value);
  return Boolean(match && !match[3]!.trim());
}

/** PlantUML Timing, “Using notes”. A standalone note belongs to the
 * current coordinate. Its literal block can contain command-like text.
 * https://plantuml.com/timing-diagram#using-notes */
export function readTimingNote(
  lines: readonly string[], index: number, value: string, at: SourceLocation, time: number,
  trackMode: (id: string) => string | undefined,
): NoteResult | undefined {
  const match = header.exec(value);
  const refuse = (message: string, hint: string, column = at.column) => ({ message, hint, column });
  if (!match) {
    const head = prefix.exec(value)?.[0];
    if (!head) return undefined;
    return refuse('A timing note needs a nonnumeric source track name.',
      'Use a declared letter/underscore alias after note top/bottom of.', at.column + head.length);
  }
  const track = match[2]!;
  const mode = trackMode(track);
  if (!mode) return refuse('Unknown timing track "' + track + '".', 'Declare this track before its annotations.',
    at.column + match.indices![2]![0]);
  const position = match[1]!.toLowerCase() as 'top' | 'bottom';
  const suffix = match[3]!.trimStart();
  let label: string;
  let rows: SourceLocation[];
  let next = index + 1;
  if (suffix) {
    const column = at.column + value.length - suffix.length;
    if (!suffix.startsWith(':'))
      return refuse('Malformed timing note suffix.', 'Use : text or a multiline body ending with end note.', column);
    const body = suffix.slice(1).trimStart();
    if (!body) return refuse('An inline timing note needs text after the colon.',
      'For an intentionally empty note, open a block and close it with end note.');
    const display = structuralDisplay(body, { ...at, column: at.column + value.length - body.length });
    label = display.text;
    rows = display.rows;
  } else {
    const body: string[] = [];
    rows = [];
    while (next < lines.length && !endNote.test(lines[next]!.trim())) {
      const raw = lines[next]!;
      if (/^@enduml$/i.test(raw.trim())) break;
      const display = structuralDisplay(raw.trim(), { line: next + 1, column: raw.length - raw.trimStart().length + 1 });
      body.push(display.text);
      rows.push(...display.rows);
      next++;
    }
    if (next >= lines.length || !endNote.test(lines[next]!.trim()))
      return refuse('Unclosed timing note.', 'Close it with end note.');
    next++;
    label = body.join('\n');
  }
  const warning = ['robust', 'analog', 'clock'].includes(mode) ? {
    severity: 'warning' as const, code: 'timing-note-extension', location: at,
    message: 'PlantUML omits ' + mode + ' notes. Inkstick displays the authored note.',
    hint: 'For shared note presentation, use a concise or binary track.',
  } : undefined;
  return { note: { track, at: time, position, label }, rows, next, ...(warning && { warning }) };
}

/** PlantUML Timing, “Annotate signal with comment”. A separator in a
 * quoted state, brace alternative or display tag is part of that value.
 * https://plantuml.com/timing-diagram#annotate-signal-with-comment */
export function splitTimingStateCaption(value: string, at: SourceLocation): { token: string; caption?: Display } {
  let quoted = false;
  let braces = 0;
  let tag = false;
  for (let index = 0; index < value.length; index++) {
    const character = value[index]!;
    if (quoted && character === '\\') {
      index++;
      continue;
    }
    if (character === '"') quoted = !quoted;
    if (quoted) continue;
    if (character === '{') braces++;
    if (character === '}') braces--;
    if (character === '<') tag = true;
    if (character === '>') tag = false;
    if (character !== ':' || braces || tag) continue;
    const paintStart = value.lastIndexOf('#', index - 1);
    if (paintStart >= 0 && isTimingPaintProperty(value.slice(Math.max(paintStart, value.lastIndexOf(';', index - 1)) + 1, index)))
      continue;
    const token = value.slice(0, index).trimEnd();
    const label = value.slice(index + 1).trimStart();
    return { token, ...(label && { caption: structuralDisplay(label, { ...at, column: at.column + value.length - label.length }) }) };
  }
  return { token: value };
}

export function addTimingNote(
  notes: SourceNote[], map: SourceMap, note: SourceNote, at: SourceLocation, rows: SourceLocation[],
): string {
  const path = 'notes.' + notes.length;
  map[path] = map[path + '.track'] = map[path + '.at'] = at;
  if (rows[0]) map[path + '.label'] = rows[0];
  rows.forEach((row, index) => { map[path + '.label.$display.' + index] = row; });
  notes.push(note);
  return path;
}
