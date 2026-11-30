import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { MapEntry } from './model.js';
import { mapInlineDisplayOrigins, readInlineDisplay, type InlineDisplay } from './text-display.js';
import { sourceIdentity, type SourceMap } from './text-source.js';
import { readClassifierClauses, type ClassifierClause } from './text-classifier-clauses.js';

type MapIssue = Pick<Diagnostic, 'message' | 'hint'> & { location: SourceLocation; code?: string };
const mapHint = 'Use map Name, or put one key => value on each line of a braced Map body.';

interface MapHeader {
  name: string;
  nameAt: SourceLocation;
  label?: InlineDisplay;
  quotedIdentity?: boolean;
  mapBody: boolean;
  emptyBody: boolean;
  clauses: ClassifierClause[];
}

/** PlantUML Object “Map table or associative array” uses a dedicated
 * panel declaration. Resolve its name through the structural reader
 * while keeping the authored display title and literal rows separate.
 * https://plantuml.com/object-diagram#map-table-or-associative-array */
export function readMapHeader(statement: string, location: SourceLocation, separator: string | false = '.'): MapHeader | { issue: MapIssue } | undefined {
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
  const clauses = readClassifierClauses(statement, cursor, separator);
  if ('issue' in clauses) {
    const { offset, message, hint } = clauses.issue;
    return { issue: { message, hint, location: at(offset) } };
  }
  cursor = clauses.end;
  const suffix = statement.slice(cursor);
  if (clauses.targets.length && suffix.startsWith('{') && !/^\{\s*\}$/.test(suffix)) return {
    issue: {
      message: 'A Map clause cannot open an entry body.',
      hint: 'Declare entries in a separate Map body before a flat clause.',
      location: at(cursor),
    },
  };
  const mapBody = suffix === '{';
  if (suffix && !mapBody && !/^\{\s*\}$/.test(suffix)) {
    const inlineRow = /^\{\s*/.exec(suffix)?.[0].length;
    if (inlineRow !== undefined) return fail(cursor + inlineRow, 'Map entries need separate source lines.');
    return fail(cursor, 'Unexpected text after the Map declaration.');
  }
  return { name: id, nameAt, ...(label && { label }), quotedIdentity, mapBody, emptyBody: suffix.startsWith('{') && !mapBody, clauses: clauses.targets };
}

interface LocatedEntry {
  key: InlineDisplay;
  value?: InlineDisplay;
  at: SourceLocation;
}

interface MapRowLink {
  key: string;
  target: string;
  keyAt: SourceLocation;
  targetAt: SourceLocation;
  arrowAt: SourceLocation;
  shaftLength: number;
}

interface MapBody {
  entries: MapEntry[];
  links: MapRowLink[];
  end: number;
  diagnostics: Diagnostic[];
}

const mapRowArrow = /\*(-+)>/;
const declaredMapTarget = /^[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*$/;

export function readMapBody(lines: readonly string[], first: number, declaration: SourceLocation, mapBody: boolean,
  path: string, sourceMap: SourceMap, resolveTarget: (name: string) => string | undefined): MapBody | { issue: MapIssue } {
  if (!mapBody) return { entries: [], links: [], end: first, diagnostics: [] };
  const saved = new Map<string, LocatedEntry>();
  const links: MapRowLink[] = [];
  const diagnostics: Diagnostic[] = [];
  for (let index = first + 1; index < lines.length; index++) {
    const raw = lines[index]!;
    const value = raw.trim();
    if (value === '}') {
      const entries = [...saved.values()].map(({ key, value, at }, index) => {
        const entry = `${path}.${index}`;
        sourceMap[entry] = at;
        mapInlineDisplayOrigins(sourceMap, entry + '.key', key);
        if (value) mapInlineDisplayOrigins(sourceMap, entry + '.value', value);
        return { key: key.text, ...(value && { value: value.text }) };
      });
      return { entries, links, end: index, diagnostics };
    }
    if (/^@enduml$/i.test(value)) break;
    if (!value || value.startsWith("'")) continue;
    const at = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const assignment = value.indexOf('=>');
    const link = assignment < 0 ? mapRowArrow.exec(value) : undefined;
    if (!link && assignment < 0) return { issue: { location: at, message: 'Expected => or *-> in a map row.', hint: mapHint } };
    const delimiter = link?.index ?? assignment;
    const left = value.slice(0, delimiter).trimEnd();
    const tail = value.slice(delimiter + (link?.[0].length ?? 2));
    const right = tail.trimStart();
    const key = readInlineDisplay(left, at);
    const rightAt = { ...at, column: at.column + value.length - right.length };
    let display: InlineDisplay | undefined;
    if (link) {
      if (!declaredMapTarget.test(right)) return { issue: {
        location: rightAt, message: 'Expected a declared element alias after the map row arrow.',
        hint: 'Write the source alias, or its qualified path, of an element declared above the Map.',
      } };
      const target = resolveTarget(right);
      if (target === undefined) return { issue: {
        location: rightAt, message: `Map row target ${JSON.stringify(right)} has not been declared.`,
        hint: 'Declare the target before the Map and use its source alias.',
      } };
      // PlantUML Object “Map table or associative array” lets a row
      // carry an edge in place of a textual value. A later assignment
      // can update the displayed cell while earlier links keep its key.
      // https://plantuml.com/object-diagram#map-table-or-associative-array
      links.push({ key: key.text, target, keyAt: at, targetAt: rightAt,
        arrowAt: { ...at, column: at.column + delimiter }, shaftLength: link[1]!.length });
    } else {
      display = readInlineDisplay(right, rightAt);
    }
    if (saved.has(key.text)) diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-notation-noop', path: '$', location: at,
      message: `Map key ${JSON.stringify(key.text)} replaces its previous value.`,
      endLocation: { ...at, column: at.column + left.length },
    }, lines));
    // Updating a key leaves its original position and gives it the new
    // physical source location. Source blanks after => are empty cells.
    saved.set(key.text, { key, value: display, at });
  }
  return { issue: { location: declaration, message: 'Unclosed Map body.', hint: 'Close the Map with a brace on its own line.' } };
}
