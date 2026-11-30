import type { SourceLocation } from './diagnostics.js';
import { MathError, mathSpan } from './math.js';
import type { TextAlignment } from './model.js';
import type { SourceMap } from './text-source.js';

// PlantUML “Newline” distinguishes a display control from a generated
// physical row. Retain the observed scalar values for preprocessing
// expressions and raw source identities. Decode only display fields.
// https://plantuml.com/newline
export const sourceDisplayControls = {
  newline: '\ue100', left: '\ue101', right: '\ue102', backslash: '\ue110', tab: '\ue111',
} as const;

function sourceFormulaEnd(value: string, start: number): number | undefined {
  try { return mathSpan(value, start)?.end; }
  catch (error) { if (!(error instanceof MathError)) throw error; }
}

/** Inline graphics are data, even when their tags contain a type delimiter,
 * assignment or modifier. Keep one placeholder per UTF-16 code unit
 * so member captures can recover the exact authored text.
 * QR envelope observed in PlantUML 1.2026.8.
 * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
export function maskDisplayPunctuation(value: string): string {
  let retained = 0;
  const parts: string[] = [];
  for (const opening of value.matchAll(/<(?:qrcode(?=[:\s])|diagram:|(?:math|latex)>)/g)) {
    const start = opening.index;
    if (start < retained) continue;
    const tag = opening[0];
    const end = tag === '<qrcode' || tag === '<diagram:' ? value.indexOf('>', start + tag.length) + 1 : sourceFormulaEnd(value, start);
    if (!end) continue;
    parts.push(value.slice(retained, start), 'X'.repeat(end - start));
    retained = end;
  }
  return parts.length ? parts.join('') + value.slice(retained) : value;
}

/** Match a source shape with indices and restore its authored captures.
 * The quote scanner sees only the enclosing delimiter while the model
 * receives punctuation inside the encoded payload verbatim. */
export function matchDisplaySyntax(pattern: RegExp, source: string): RegExpExecArray | null {
  const syntax = maskDisplayPunctuation(source);
  const match = pattern.exec(syntax);
  if (!match || syntax === source) return match;
  for (const [index, range] of match.indices!.entries()) {
    if (range) match[index] = source.slice(range[0], range[1]);
  }
  if (match.groups && match.indices!.groups) {
    for (const [name, range] of Object.entries(match.indices!.groups)) {
      if (range) match.groups[name] = source.slice(range[0], range[1]);
    }
  }
  match.input = source;
  return match;
}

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
const literalControl: Readonly<Record<string, string>> = {
  [sourceDisplayControls.left]: '\\l', [sourceDisplayControls.right]: '\\r',
};
const codeControl: Readonly<Record<string, string>> = {
  ...literalControl,
  [sourceDisplayControls.newline]: '↵',
  [sourceDisplayControls.backslash]: '\\',
  [sourceDisplayControls.tab]: '\\t',
};

type DisplayMode = 'caption' | 'literal' | 'code' | 'name' | 'note-inline' | 'note-body';

export function readInlineDisplay(
  token: string, at: SourceLocation, quoted = false, mode: DisplayMode = 'caption',
): InlineDisplay {
  const raw = quoted ? token.slice(1, -1) : token;
  const decodeEscapes = mode === 'caption' || mode === 'note-inline';
  const location = { ...at, column: at.column + Number(quoted) };
  let text = '';
  const columns: number[][] = [[]];
  let carriage = false;
  let alignment: DisplayAlignment | undefined;
  for (let index = 0; index < raw.length; index++) {
    let column = location.column + index;
    let value = raw[index]!;
    // Source escape sequences apply to surrounding display text. Start
    // using them again after the formula's paired delimiter.
    const formulaEnd = value === '<' && mode !== 'code' && mode !== 'name' ? sourceFormulaEnd(raw, index) : undefined;
    if (formulaEnd !== undefined) {
      text += raw.slice(index, formulaEnd);
      for (; index < formulaEnd; index++) columns.at(-1)!.push(location.column + index);
      index--;
      carriage = false;
      continue;
    }
    const control = alignmentControl[value];
    // PlantUML display alignment follows the final control in the
    // caption, including the rows already accumulated before it.
    if (mode === 'name') {
      const next = raw[index + 1];
      if (value === '\\' && (next === '"' || next === '\\')) {
        value = next;
        index++;
        column++;
      }
    } else if (mode === 'code') value = codeControl[value] ?? value;
    else if (mode === 'note-body' && (control || value === sourceDisplayControls.backslash)) {
      // Native note bodies retain these controls as literal display data.
      // Inline notes use the same escape syntax as action captions.
      // https://plantuml.com/activity-diagram-beta#f4c6f851b00d5518
    } else if (mode === 'note-body' && value === '\\' && raw[index + 1] === 't') {
      value = '\t';
      index++;
    } else if (mode === 'literal' && control) value = literalControl[value]!;
    else if (control) {
      alignment = { value: control, location: { ...location, column } };
      value = control === 'left' ? '\n' : '\r';
    } else if (value === sourceDisplayControls.newline) value = '\n';
    else if (value === sourceDisplayControls.tab) value = '\t';
    else if (value === sourceDisplayControls.backslash) {
      if (decodeEscapes && raw[index + 1] === 't') {
        value = '\t';
        index++;
      } else value = '\\';
    }
    else if (decodeEscapes && value === '\\') {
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
        if (mode === 'note-inline' && next === '\\' && raw[index + 1] === 't') {
          value = '\t';
          index++;
        }
      }
    }
    text += value;
    if (value === '\r' || value === '\n') {
      if (!(carriage && value === '\n')) columns.push([]);
    } else {
      for (let offset = 0; offset < value.length; offset++) columns.at(-1)!.push(column);
    }
    carriage = value === '\r';
  }
  return {
    text, location, columns, rows: columns.map(row => ({ ...location, column: row[0] ?? location.column })),
    ...(alignment && { alignment }),
  };
}

/** PlantUML Creole and Common commands preserve relative indentation
 * inside code blocks and on tree rows. Ordinary display rows are trimmed.
 * https://plantuml.com/creole
 * https://plantuml.com/commons */
export function readDisplayBody(
  rows: readonly { raw: string; line: number }[], mode: 'caption' | 'literal' | 'note-body' = 'caption',
): InlineDisplay[] {
  const common = rows.reduce((margin, { raw }) => raw.trim()
    ? Math.min(margin, raw.length - raw.trimStart().length) : margin, Infinity);
  let code = false;
  return rows.map(({ raw, line }) => {
    const trimmed = raw.trim();
    const fence = trimmed === '<code>' || trimmed === '</code>';
    const indent = !fence && (code || trimmed.startsWith('|_')) ? Math.min(common, raw.length)
      : raw.length - raw.trimStart().length;
    const value = !fence && (code || trimmed.startsWith('|_')) ? raw.slice(indent) : trimmed;
    const display = readInlineDisplay(value, { line, column: indent + 1 }, false, code && !fence ? 'code' : mode);
    if (fence) code = trimmed === '<code>';
    return display;
  });
}

export function mapInlineDisplay(map: SourceMap, path: string, display: { location: SourceLocation; rows?: SourceLocation[] }): void {
  map[path] = display.location;
  display.rows?.forEach((location, index) => { map[`${path}.$display.${index}`] = location; });
}

/** Map decoded caption units to their original physical columns. */
export function mapInlineDisplayOrigins(
  sourceMap: SourceMap, path: string, display: InlineDisplay,
  authored: (location: SourceLocation) => SourceLocation = location => location,
): void {
  sourceMap[path] = authored(display.location);
  display.rows.forEach((row, index) => {
    const displayOrigins = display.columns[index]!.map((column, offset) =>
      ({ offset, length: 1, location: authored({ ...row, column }) }));
    sourceMap[`${path}.$display.${index}`] = { ...authored(row),
      displayColumns: displayOrigins.map(unit => unit.location.column), displayOrigins };
  });
}
