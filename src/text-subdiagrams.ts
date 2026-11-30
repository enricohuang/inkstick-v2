import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { subdiagramDiagnosticAt, subdiagramLimits } from './subdiagrams.js';
import { sourceDisplayControls } from './text-display.js';
import { sourceLines, type TextCompilation } from './text-source.js';

interface ChildSource {
  id: string;
  source: string;
  opening: SourceLocation;
  closing: SourceLocation;
  map: LocationMap;
}
type LocationMap = (location: SourceLocation) => SourceLocation;
export type SubdiagramSource =
  | { source: string; map: LocationMap; children: ChildSource[] }
  | { error: Diagnostic };

const rowStarts = (source: string) => [0, ...Array.from(source.matchAll(/\n/g), match => match.index + 1)];

function position(rows: readonly number[], offset: number): SourceLocation {
  let left = 0, right = rows.length;
  while (right - left > 1) {
    const middle = (left + right) >>> 1;
    if (rows[middle]! > offset) right = middle;
    else left = middle;
  }
  return { line: left + 1, column: offset - rows[left]! + 1 };
}

function locationMap(source: string, outerRows: readonly number[], origins: readonly number[], end: number): LocationMap {
  const rows = rowStarts(source);
  return location => {
    const offset = (rows[location.line - 1] ?? source.length) + location.column - 1;
    return { ...location, ...position(outerRows, origins[offset] ?? end) };
  };
}

function newlineLength(source: string, at: number): number {
  if (source[at] === '\n' || source[at] === sourceDisplayControls.newline) return 1;
  if (!source.startsWith('\\n', at)) return 0;
  let preceding = at;
  while (source[preceding - 1] === '\\') preceding--;
  return (at - preceding) % 2 === 0 ? 2 : 0;
}

function childSource(source: string, start: number, end: number): { text: string; origins: number[] } {
  const origins: number[] = [];
  const text: string[] = [];
  const first = source.slice(start, end).search(/[^ \t]/) + start;
  const inline = source[first] !== '\n';
  for (let offset = start; offset < end;) {
    const displayBreak = inline ? newlineLength(source, offset) : 0;
    origins.push(offset);
    if (displayBreak) {
      text.push('\n');
      offset += displayBreak;
    } else {
      text.push(source[offset]!);
      offset++;
    }
  }
  return { text: text.join(''), origins };
}

const unavailableFamilies = /^(?:@start)?(salt|mindmap|wbs|gantt|json|yaml|ditaa|nwdiag|archimate|ebnf|regex|chart|packetdiag)\b/i;

/** PlantUML “Sub-diagram”, Basic example. A logical line break opens
 * the nested reader, and a line-leading delimiter closes it. The marker
 * in the enclosing display is generated while its source origin remains
 * the opening brace, including when the entire child is on one physical row.
 * https://plantuml.com/sub-diagram */
export function extractSubdiagrams(value: string, depth = 0): SubdiagramSource {
  if (!value.includes('{{')) return { source: value, map: location => location, children: [] };
  const source = sourceLines(value).join('\n');
  const rows = rowStarts(source);
  const children: ChildSource[] = [];
  const parts: string[] = [], origins: number[] = [];
  const error = (message: string, at: number, unsupported = false): SubdiagramSource => ({ error: {
    severity: 'error', code: unsupported ? 'text-unsupported' : 'text-syntax', path: '$',
    message, location: position(rows, at),
    hint: unsupported ? 'Use a supported UML or flowchart child within the nesting budget.'
      : 'Begin a child on a new line after {{ and close it with }} on a new line.',
  } });
  const appendSource = (start: number, end: number) => {
    parts.push(source.slice(start, end));
    for (let at = start; at < end; at++) origins.push(at);
  };

  let previous = 0, rowStart = 0, nests = 0, opening = 0, code = false;
  for (const match of source.matchAll(/<code>|<\/code>|\{\{|\}\}|\n|\\n|\ue100/g)) {
    const at = match.index;
    const lineBreak = newlineLength(source, at);
    if (lineBreak) rowStart = at + lineBreak;
    if (source[at - 1] === '~') continue;
    if (match[0] === '<code>') code = true;
    if (match[0] === '</code>') code = false;
    if (code) continue;
    if (match[0] === '{{') {
      let after = at + 2;
      while (source[after] === ' ' || source[after] === '\t') after++;
      if (!newlineLength(source, after)) continue;
      if (depth + nests >= subdiagramLimits.depth) return error('Subdiagram nesting exceeds eight levels.', at, true);
      if (!nests) opening = at;
      nests++;
    } else if (match[0] === '}}' && nests && /^[ \t]*$/.test(source.slice(rowStart, at))) {
      if (--nests) continue;
      const body = childSource(source, opening + 2, at);
      const unsupported = unavailableFamilies.exec(body.text.trimStart());
      if (unsupported) return error(`Embedded ${unsupported[1]} diagrams are outside Inkstick's UML/flowchart scope.`, opening, true);
      const id = 'subdiagram_' + (children.length + 1);
      children.push({ id, source: body.text, opening: position(rows, opening), closing: position(rows, at),
        map: locationMap(body.text, rows, body.origins, at) });
      appendSource(previous, opening);
      const marker = `<diagram:${id}>`;
      parts.push(marker);
      for (let index = 0; index < marker.length; index++) origins.push(opening);
      previous = at + 2;
    }
  }
  if (nests) return error('Unclosed subdiagram; expected }}.', opening);
  if (!children.length) return { source: value, map: location => location, children };
  appendSource(previous, source.length);
  const normalized = parts.join('');
  return { source: normalized, map: locationMap(normalized, rows, origins, source.length), children };
}

/** Compose display offsets as well as command locations. Several logical
 * lines of an escaped caption can resolve to one physical source row. */
export function mapSubdiagramCompilation(
  compilation: TextCompilation, map: LocationMap, lines: readonly string[], child?: ChildSource,
): TextCompilation {
  const sourceMap = Object.fromEntries(Object.entries(compilation.sourceMap ?? {}).map(([path, location]) => {
    const { displayColumns, displayOrigins, ...coordinate } = location;
    const mapped = map(coordinate);
    const origins = displayOrigins ?? displayColumns?.map((column, offset) => ({ offset, length: 1, location: { ...coordinate, column } }));
    if (origins) mapped.displayOrigins = origins.map(span => ({ ...span, location: map(span.location) }));
    return [path, mapped];
  }));
  const diagnostics = compilation.diagnostics.map(issue => {
    const mapped = child ? subdiagramDiagnosticAt(child.id, issue) : issue;
    const location = issue.location ? map(issue.location) : child?.opening;
    const end = issue.endLocation ? map(issue.endLocation) : undefined;
    return withSourceContext({ ...mapped, location, sourceLine: undefined,
      endLocation: end?.line === location?.line ? end : undefined }, lines);
  });
  return { ...compilation, sourceMap, diagnostics };
}
