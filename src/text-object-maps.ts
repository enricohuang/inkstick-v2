import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { MapEntry } from './model.js';
import { mapInlineDisplayOrigins, readInlineDisplay, type InlineDisplay } from './text-display.js';
import { sourceIdentity, type SourceMap } from './text-source.js';

type MapIssue = Pick<Diagnostic, 'message' | 'hint'> & { location: SourceLocation; code?: string };
const mapHint = 'Use map Name, or put one key => value on each line of a braced Map body.';

interface MapHeader {
  name: string;
  nameAt: SourceLocation;
  label?: InlineDisplay;
  quotedIdentity?: boolean;
  mapBody: boolean;
}

/** PlantUML Object “Map table or associative array” uses a dedicated
 * panel declaration. Resolve its name through the structural reader
 * while keeping the authored display title and literal rows separate.
 * https://plantuml.com/object-diagram#map-table-or-associative-array */
export function readMapHeader(statement: string, location: SourceLocation): MapHeader | { issue: MapIssue } | undefined {
  const head = /^map(?:\s+|$)/i.exec(statement);
  if (!head || /^[-.:<>]/.test(statement.slice(head[0].length))) return;
  const at = (offset: number) => ({ ...location, column: location.column + offset });
  const fail = (offset: number, message: string) => ({ issue: { message, hint: mapHint, location: at(offset) } });
  const start = head[0].length;
  const rest = statement.slice(start);
  const name = /^(?:"(?:[^"\\]|\\.)*"|[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*)/.exec(rest)?.[0];
  if (!name) return fail(start, 'Expected a Map name or quoted display title.');
  const quoted = name.startsWith('"');
  let cursor = start + name.length;
  while (/\s/.test(statement[cursor] ?? '')) cursor++;
  const label = quoted ? readInlineDisplay(name, at(start), true) : undefined;
  let id = sourceIdentity(name);
  let nameAt = at(start);
  let quotedIdentity = quoted;
  const alias = /^as\s+([A-Za-z_][\w-]*)(?=\s|\{|$)/id.exec(statement.slice(cursor));
  if (/^as\b/i.test(statement.slice(cursor))) {
    if (!quoted || !alias) return fail(start, 'A Map alias follows its quoted display title.');
    id = alias[1]!;
    nameAt = at(cursor + alias.indices![1]![0]);
    quotedIdentity = false;
    cursor += alias[0].length;
    while (/\s/.test(statement[cursor] ?? '')) cursor++;
  }
  const suffix = statement.slice(cursor);
  const mapBody = suffix === '{';
  if (suffix && !mapBody && !/^\{\s*\}$/.test(suffix)) {
    const inlineRow = /^\{\s*/.exec(suffix)?.[0].length;
    if (inlineRow !== undefined) return fail(cursor + inlineRow, 'Map entries need separate source lines.');
    return fail(cursor, 'Unexpected text after the Map declaration.');
  }
  return { name: id, nameAt, ...(label && { label }), quotedIdentity, mapBody };
}

interface LocatedEntry {
  key: InlineDisplay;
  value: InlineDisplay;
  at: SourceLocation;
}

export function readMapBody(lines: readonly string[], first: number, declaration: SourceLocation, mapBody: boolean,
  path: string, sourceMap: SourceMap): { entries: MapEntry[]; end: number; diagnostics: Diagnostic[] } | { issue: MapIssue } {
  if (!mapBody) return { entries: [], end: first, diagnostics: [] };
  const saved = new Map<string, LocatedEntry>();
  const diagnostics: Diagnostic[] = [];
  for (let index = first + 1; index < lines.length; index++) {
    const raw = lines[index]!;
    const value = raw.trim();
    if (value === '}') {
      const entries = [...saved.values()].map(({ key, value, at }, index) => {
        const entry = `${path}.${index}`;
        sourceMap[entry] = at;
        mapInlineDisplayOrigins(sourceMap, entry + '.key', key);
        mapInlineDisplayOrigins(sourceMap, entry + '.value', value);
        return { key: key.text, value: value.text };
      });
      return { entries, end: index, diagnostics };
    }
    if (/^@enduml$/i.test(value)) break;
    if (!value || value.startsWith("'")) continue;
    const at = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const delimiter = value.indexOf('=>');
    if (delimiter < 0) return { issue: { location: at, message: 'Expected a keyed Map row.', hint: mapHint } };
    const left = value.slice(0, delimiter).trimEnd();
    const tail = value.slice(delimiter + 2);
    const right = tail.trimStart();
    const key = readInlineDisplay(left, at);
    const display = readInlineDisplay(right, { ...at, column: at.column + delimiter + 2 + tail.length - right.length });
    if (saved.has(key.text)) diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-notation-noop', path: '$', location: at,
      message: 'This Map key replaces its earlier value.', hint: 'Keep one assignment per key when replacements are unintended.',
    }, lines));
    // Updating a key leaves its original position and gives it the new
    // physical source location. Source blanks after => are empty cells.
    saved.set(key.text, { key, value: display, at });
  }
  return { issue: { location: declaration, message: 'Unclosed Map body.', hint: 'Close the Map with a brace on its own line.' } };
}
