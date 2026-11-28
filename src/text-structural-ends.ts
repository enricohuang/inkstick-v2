import type { SourceLocation } from './diagnostics.js';
import type { DiagramEdge } from './model.js';
import type { SourceMap } from './text-source.js';

const quoted = String.raw`"(?:[^"\\]|\\.)*"`;
const primary = new RegExp('^' + quoted);

/** PlantUML Class “Role label to associations”. A bare left role
 * takes the longest token that leaves a valid arrow. A bare right
 * role needs a separator before the following name.
 * https://plantuml.com/class-diagram#role-label-to-associations */
export function endCaptionPattern(side: 'left' | 'right'): string {
  const bare = side === 'left' ? '[^\\s"]+' : '[^\\s"]+(?=\\s)';
  // Consume separated slashes and incomplete pairs so diagnostics point
  // to the delimiter instead of reporting an unrecognized relationship.
  return quoted + '(?:\\s*/(?:\\s*(?:' + quoted + '|' + bare + '))?)?';
}

export interface StructuralDisplay {
  text: string;
  location: SourceLocation;
  rows: SourceLocation[];
  columns: number[][];
}

export type StructuralEndCaption = { location: SourceLocation } & (
  { text: string; rows?: SourceLocation[] } | { primary: StructuralDisplay; secondary: StructuralDisplay }
);

type Refusal = { error: { message: string; hint: string; location: SourceLocation } };

const escapes: Record<string, string> = { '\\': '\\', 'n': '\n', 'l': '\n', 'r': '\r', 't': '\t' };

export function structuralDisplay(token: string, at: SourceLocation, quotedPart = false): StructuralDisplay {
  const raw = quotedPart ? token.slice(1, -1) : token;
  const location = { ...at, column: at.column + Number(quotedPart) };
  let text = '';
  const columns: number[][] = [[]];
  let carriage = false;
  for (let index = 0; index < raw.length; index++) {
    let column = location.column + index;
    let value = raw[index]!;
    if (value === '\\') {
      const next = raw[index + 1];
      if (next === '"' && quotedPart) {
        value = next;
        index++;
        column++;
      } else if (next !== undefined && Object.hasOwn(escapes, next)) {
        value = escapes[next]!;
        index++;
      }
    }
    text += value;
    if (value === '\r' || value === '\n') {
      if (!(carriage && value === '\n')) columns.push([]);
    } else columns.at(-1)!.push(column);
    carriage = value === '\r';
  }
  return { text, location, columns, rows: columns.map(row => ({ ...location, column: row[0] ?? location.column })) };
}

export function readStructuralEndCaption(token: string, location: SourceLocation): StructuralEndCaption | Refusal {
  const first = primary.exec(token)![0];
  const tail = token.slice(first.length);
  const at = (offset: number) => ({ ...location, column: location.column + offset });
  const refuse = (message: string, hint: string, origin: SourceLocation = location): Refusal =>
    ({ error: { message, hint, location: origin } });
  if (!tail) {
    if (first.length === 2)
      return refuse('Element names cannot be empty.', 'Supply a nonempty quoted end caption.');
    // A scalar label preserves the lexical string except for escaped
    // quotation marks. A paired caption consumes display escapes.
    return { location, text: first.slice(1, -1).replace(/\\(["\\])/g, '$1') };
  }
  if (first.length === 2)
    return refuse('The primary end caption cannot be empty.', 'Write a nonempty quoted caption followed immediately by /role.');
  const separator = tail.indexOf('/');
  if (separator !== 0)
    return refuse('Expected a graph relationship arrow.', 'Put /role immediately after the closing quote.', at(first.length + separator));
  const second = tail.slice(1);
  const body = at(first.length + 1);
  if (!second || /^\s/.test(second)) return refuse('Expected a role caption immediately after /.',
    'Use "1"/owner or "1"/"long role" without spaces around /.', body);
  return { location, primary: structuralDisplay(first, location, true), secondary: structuralDisplay(second, body, second.startsWith('"')) };
}

export function assignStructuralEndCaption(edge: DiagramEdge, end: 'source' | 'target', caption: StructuralEndCaption,
  displayOnly: boolean, path: string, map: SourceMap): void {
  if ('text' in caption) {
    const { text } = caption;
    const field = !displayOnly && !text.includes('/') && /^[0-9*]/.test(text) ? `${end}Multiplicity` as const : `${end}Role` as const;
    edge[field] = text;
    mapStructuralDisplay(map, `${path}.${field}`, caption);
    return;
  }
  const field = `${end}EndLabels` as const;
  const origin = `${path}.${field}`;
  edge[field] = { primary: caption.primary.text, secondary: caption.secondary.text };
  map[origin] = caption.location;
  for (const part of ['primary', 'secondary'] as const) {
    mapStructuralDisplay(map, `${origin}.${part}`, caption[part]);
  }
}

export function mapStructuralDisplay(map: SourceMap, path: string, display: { location: SourceLocation; rows?: SourceLocation[] }): void {
  map[path] = display.location;
  display.rows?.forEach((location, index) => { map[`${path}.$display.${index}`] = location; });
}
