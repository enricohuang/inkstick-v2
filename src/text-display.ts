import type { SourceLocation } from './diagnostics.js';
import type { TextAlignment } from './model.js';
import type { SourceMap } from './text-source.js';

// PlantUML “Newline” distinguishes a display control from a generated
// physical row. Retain the observed scalar values for preprocessing
// expressions and raw source identities. Decode only display fields.
// https://plantuml.com/newline
export const sourceDisplayControls = {
  newline: '\ue100', left: '\ue101', right: '\ue102', backslash: '\ue110', tab: '\ue111',
} as const;

type DisplayAlignment = { value: Exclude<TextAlignment, 'center'>; location: SourceLocation };

export interface InlineDisplay {
  text: string;
  location: SourceLocation;
  rows: SourceLocation[];
  columns: number[][];
  alignment?: DisplayAlignment;
}

const backslashEscapes: Record<string, string> = { '\\': '\\', n: '\n', l: '\n', r: '\r', t: '\t' };
const alignmentControl: Readonly<Record<string, DisplayAlignment['value']>> = {
  [sourceDisplayControls.left]: 'left', [sourceDisplayControls.right]: 'right',
};

export function readInlineDisplay(token: string, at: SourceLocation, quoted = false): InlineDisplay {
  const raw = quoted ? token.slice(1, -1) : token;
  const location = { ...at, column: at.column + Number(quoted) };
  let text = '';
  const columns: number[][] = [[]];
  let carriage = false;
  let alignment: DisplayAlignment | undefined;
  for (let index = 0; index < raw.length; index++) {
    let column = location.column + index;
    let value = raw[index]!;
    const control = alignmentControl[value];
    // PlantUML display alignment follows the final control in the
    // caption, including the rows already accumulated before it.
    if (control) {
      alignment = { value: control, location: { ...location, column } };
      value = control === 'left' ? '\n' : '\r';
    } else if (value === sourceDisplayControls.newline) value = '\n';
    else if (value === sourceDisplayControls.tab) value = '\t';
    else if (value === sourceDisplayControls.backslash) {
      if (raw[index + 1] === 't') {
        value = '\t';
        index++;
      } else value = '\\';
    }
    else if (value === '\\') {
      const next = raw[index + 1];
      if (next === '"' && quoted) {
        value = next;
        index++;
        column++;
      } else if (next !== undefined && Object.hasOwn(backslashEscapes, next)) {
        if (next === 'l' || next === 'r') {
          alignment = { value: next === 'l' ? 'left' : 'right', location: { ...location, column } };
        }
        value = backslashEscapes[next]!;
        index++;
      }
    }
    text += value;
    if (value === '\r' || value === '\n') {
      if (!(carriage && value === '\n')) columns.push([]);
    } else columns.at(-1)!.push(column);
    carriage = value === '\r';
  }
  return {
    text, location, columns, rows: columns.map(row => ({ ...location, column: row[0] ?? location.column })),
    ...(alignment && { alignment }),
  };
}

export function mapInlineDisplay(map: SourceMap, path: string, display: { location: SourceLocation; rows?: SourceLocation[] }): void {
  map[path] = display.location;
  display.rows?.forEach((location, index) => { map[`${path}.$display.${index}`] = location; });
}
