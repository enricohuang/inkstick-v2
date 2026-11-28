import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { JsonData } from './json-data.js';
import { JsonReadError, readJsonWith } from './json-reader.js';
import { readInlineDisplay, type InlineDisplay } from './text-display.js';
import { backgroundValue } from './text-colors.js';
import type { BackgroundPaint } from './model.js';
import type { SourceMap } from './text-source.js';

const name = /^[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*/;
const quoted = /^"(?:[^"\\]|\\.)*"/;
const alias = /^as\s+([A-Za-z_][\w-]*)(?=\s|$)/i;
const dataHint = 'Write json Payload { followed by the object body, or put an array/scalar on the same line.';

type JsonIssue = Pick<Diagnostic, 'message' | 'hint'> & { location?: SourceLocation; code?: string };
interface JsonHeader {
  name: string;
  nameAt: SourceLocation;
  label?: InlineDisplay;
  stereotype?: { value: string; at: SourceLocation };
  background?: { value: BackgroundPaint; at: SourceLocation; stops?: [number, number] };
  dataColumn: number;
}

/** PlantUML Object Diagram, “Display JSON Data on Class or Object diagram”.
 * The declaration owns its source name and metadata. The data starts at
 * a distinct column and shares the RFC 8259 reader with preprocessing.
 * https://plantuml.com/object-diagram */
export function readJsonHeader(statement: string, location: SourceLocation): JsonHeader | { issue: JsonIssue } | undefined {
  const prefix = /^json(?:\s+|$)/i.exec(statement);
  if (!prefix) return;
  let cursor = prefix[0].length;
  const tail = () => statement.slice(cursor);
  if (/^[-.:<>]/.test(tail())) return; // A structural endpoint or member owner called json.
  const at = () => ({ ...location, column: location.column + cursor });
  const fail = (message: string, hint = dataHint, code?: string) => ({ issue: { message, hint, location: at(), code } });
  const skip = () => { while (/\s/.test(statement[cursor] ?? '')) cursor++; };
  const named = name.exec(tail())?.[0], title = named ? undefined : quoted.exec(tail())?.[0];
  const token = named ?? title;
  if (!token) return fail('Expected an inline JSON source name or a quoted display name.');
  let nameAt = at(), id = named;
  const label = title ? readInlineDisplay(title, nameAt, true) : undefined;
  cursor += token.length;
  skip();
  if (label) {
    const match = alias.exec(tail());
    if (!match) return { issue: { message: 'A quoted JSON title requires an unquoted alias.', location: nameAt,
      hint: 'Write json "Display title" as Payload followed by JSON data.' } };
    nameAt = { ...at(), column: at().column + match[0].lastIndexOf(match[1]!) };
    id = match[1]!;
    cursor += match[0].length;
    skip();
  } else if (/^as\b/i.test(tail())) {
    return fail('A JSON alias follows its quoted display title.', 'Write json "Display title" as Payload followed by JSON data.');
  }
  const marker = /^<<([^<>]+)>>/.exec(tail());
  const stereotype = marker ? { value: marker[1]!.trim(), at: { ...at(), column: at().column + 2 } } : undefined;
  if (marker) {
    cursor += marker[0].length;
    skip();
  }
  let background: JsonHeader['background'];
  const paint = /^#[^\s{]*/.exec(tail())?.[0];
  if (paint) {
    // PlantUML Colors, “Color gradient”. A data declaration takes one
    // background value; its named/hex stops share the document reader.
    // https://plantuml.com/color
    if (paint.startsWith('##')) return fail('Compact ## border syntax requires a class-style declaration.',
      'Use semicolon line:COLOR and line.dashed/bold/dotted on this shape; ordinary object declarations use simple backgrounds and canonical styles.');
    if (paint.includes(';')) return fail('Object declarations do not accept semicolon paint in the checked source dialect.',
      'Use a simple object background or canonical style/header fields; map declarations support the property form.');
    const secondHash = /[-|/\\]#/.exec(paint);
    if (secondHash) return { issue: {
      message: 'Use one leading # and no spaces inside this gradient.', hint: 'Use a CSS color or exactly two gradient stops.',
      location: { ...at(), column: at().column + secondHash.index + 1 },
    } };
    const parsed = backgroundValue(paint, false);
    if ('message' in parsed) return fail('This background color is not implemented.',
      'Use a CSS color name or RGB/RGBA hex value.', 'text-unsupported');
    background = { value: parsed.paint, at: at(), stops: parsed.stopOffsets };
    cursor += paint.length;
    skip();
  }
  if (cursor === statement.length) return fail('JSON data must begin on the declaration line.');
  return { name: id!, nameAt, label, stereotype, background, dataColumn: at().column - 1 };
}

/** Classify source rows without running the JSON grammar twice. Quotes and
 * escapes keep nested braces in data from consuming later UML statements. */
export function jsonBodyEnd(lines: readonly string[], first: number, column: number): number {
  const firstChar = lines[first]![column];
  if (firstChar !== '{' && firstChar !== '[') return first;
  const closures: string[] = [];
  let inString = false;
  for (let row = first; row < lines.length; row++) {
    const raw = lines[row]!;
    if (row > first && /^\s*@(?:start|end)uml\b/i.test(raw)) return row - 1;
    for (let index = row === first ? column : 0; index < raw.length; index++) {
      const char = raw[index];
      if (inString && char === '\\') index++;
      else if (char === '"') inString = !inString;
      else if (!inString) {
        if (char === '[' || char === '{') closures.push(char === '[' ? ']' : '}');
        else if (char === ']' || char === '}') {
          if (closures.pop() !== char || !closures.length) return row;
        }
      }
    }
    if (inString) return row;
  }
  return lines.length - 1;
}

interface LocatedData {
  data: JsonData;
  offset: number;
  children?: { value: LocatedData; key?: string; keyOffset?: number }[];
}

export function readJsonBody(
  lines: readonly string[], first: number, column: number, path: string, map: SourceMap,
): { data: JsonData; end: number } | { issue: JsonIssue } {
  const end = jsonBodyEnd(lines, first, column);
  const rows = [lines[first]!.slice(column), ...lines.slice(first + 1, end + 1)];
  const offsets = [0];
  for (const row of rows) offsets.push(offsets.at(-1)! + row.length + 1);
  const source = rows.join('\n');
  const at = (offset: number): SourceLocation => {
    let left = 0, right = rows.length;
    while (right - left > 1) {
      const middle = (left + right) >>> 1;
      if (offsets[middle]! <= offset) left = middle;
      else right = middle;
    }
    return { line: first + left + 1, column: offset - offsets[left]! + (left === 0 ? column : 0) + 1 };
  };
  try {
    const result = readJsonWith<LocatedData>(source, 0, {
      string: (value, offset) => ({ data: { type: 'string', value }, offset }),
      number: (value, offset) => ({ data: { type: 'number', value }, offset }),
      literal: (value, offset) => ({ data: value === null ? { type: 'null' } : { type: 'boolean', value }, offset }),
      array: (items, offset) => ({ data: { type: 'array', items: items.map(row => row.data) }, offset,
        children: items.map(value => ({ value })) }),
      object: (entries, offset) => ({ data: { type: 'object', entries: entries.map(({ key, value }) => ({ key, value: value.data })) },
        offset, children: entries }),
    });
    const root = result.value.data;
    if (result.end < source.length && source.slice(result.end).trim()) return { issue: {
      message: 'Unexpected text after JSON data.', location: at(result.end), hint: 'Put the next UML statement on a new line.',
    } };
    if (root.type !== 'object' && end !== first) return { issue: {
      message: 'Inline JSON array and scalar roots stay on the declaration line.', location: at(0),
      hint: 'Keep the root array on one line, or put multiline nested data inside an object root.',
    } };
    if (root.type === 'object' && !root.entries.length && end === first) return { issue: {
      message: 'The pinned inline JSON reader rejects a one-line empty object.', location: at(0),
      hint: 'Use an explicit JSON tree in JSON/builders, or a multiline empty object.',
    } };
    const mapString = (value: string, offset: number, key: string) => {
      let cursor = offset + 1, lineStart = cursor, row = 0, columns: number[] = [];
      const finish = () => {
        const start = at(lineStart);
        map[`${key}.$display.${row++}`] = { ...start, column: columns[0] ?? start.column, displayColumns: columns };
        columns = [];
      };
      const advance = () => { cursor += source[cursor] !== '\\' ? 1 : source[cursor + 1] === 'u' ? 6 : 2; };
      for (let index = 0; index < value.length; index++) {
        const begin = cursor;
        advance();
        if (value[index] === '\n' || value[index] === '\r') {
          finish();
          if (value[index] === '\r' && value[index + 1] === '\n') {
            index++;
            advance();
          }
          lineStart = cursor;
        } else columns.push(at(begin).column);
      }
      finish();
    };
    const mapValue = (node: LocatedData, key: string) => {
      map[key] = at(node.offset);
      for (const [index, child] of (node.children ?? []).entries()) {
        if (child.key === undefined) mapValue(child.value, `${key}.items.${index}`);
        else {
          const entry = `${key}.entries.${index}`;
          map[`${entry}.key`] = at(child.keyOffset!);
          mapString(child.key, child.keyOffset!, `${entry}.key`);
          mapValue(child.value, `${entry}.value`);
        }
      }
      if ('value' in node.data) map[`${key}.value`] = at(node.offset);
      if (node.data.type === 'string') mapString(node.data.value, node.offset, `${key}.value`);
    };
    mapValue(result.value, path);
    return { data: root, end };
  } catch (error) {
    if (!(error instanceof JsonReadError)) throw error;
    return { issue: { message: error.message, location: at(error.offset), code: error.workLimit ? 'text-unsupported' : 'text-syntax',
      hint: error.workLimit ? 'Reduce the JSON nesting or data size.' :
        'Use JSON strings with double quotes, valid numbers, booleans, null, arrays or objects; separate entries with commas.' } };
  }
}
