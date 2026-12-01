import { colorHex } from './colors.js';
import { createRichTextContext, parseRichText, RichTextError, type RichRun, type RichStyle, type RichTextContext } from './rich-text.js';

interface Located { sourceLine: number }
export interface RichParagraph extends Located { kind: 'paragraph'; runs: RichRun[] }
export interface RichHeading extends Located { kind: 'heading'; level: number; runs: RichRun[] }
export interface RichRule extends Located {
  kind: 'rule';
  style: 'solid' | 'double' | 'strong' | 'dotted';
  runs: RichRun[];
}
export interface RichListItem extends Located { level: number; number?: number; runs: RichRun[] }
export interface RichList { kind: 'list'; items: RichListItem[] }
export interface RichCode extends Located { kind: 'code'; lines: string[]; style: RichStyle }
export interface RichCell {
  runs: RichRun[];
  alignment: 'left' | 'center' | 'right';
  background?: string;
}
export interface RichTableLine extends Located { cells: RichCell[]; background?: string }
export interface RichTable { kind: 'table'; rows: RichTableLine[]; border?: string }
export interface RichTreeItem extends Located {
  level: number;
  continues: boolean;
  branches: number[];
  runs: RichRun[];
}
export interface RichTree { kind: 'tree'; items: RichTreeItem[] }
export type RichBlock = RichParagraph | RichHeading | RichRule | RichList | RichCode | RichTable | RichTree;
export interface RichBlockWarning { offset: number; message: string; hint: string }
export interface RichDocument { blocks: RichBlock[]; marked: boolean; warnings?: RichBlockWarning[] }

const rules: Readonly<Record<string, RichRule['style']>> = { '--': 'solid', '==': 'double', '__': 'strong', '..': 'dotted' };
const listMarker = /^\s*([*#]+)([^*#\s].*|\s+\S.*)$/;
const headingMarker = /^\s*(=+)\s*(\S.*)$/;
const treeMarker = /^(\s*)\|_\s?(.*)$/;
const colors = /^<#([A-Za-z0-9_]+)(?:,#?([A-Za-z0-9_]+))?>/;
const tableAlignment = { l: 'left', c: 'center', r: 'right' } as const;

function tableStart(line: string): boolean {
  const value = line.trimStart();
  const token = colors.exec(value);
  const opening = token?.[0].length ?? 0;
  return value[opening] === '|' && value[opening + 1] !== '_';
}

export function hasRichBlock(text: string): boolean {
  return text.split(/\r\n|\r|\n/).some(line => lineControl(line) !== undefined);
}

type Control =
  | { kind: 'code' | 'table' | 'tree' }
  | { kind: 'rule'; style: RichRule['style']; label: string; column: number }
  | { kind: 'heading'; level: number; label: string; column: number }
  | { kind: 'list'; level: number; numbered: boolean; label: string; column: number };

function lineControl(line: string): Control | undefined {
  const trimmed = line.trim();
  if (trimmed === '<code>') return { kind: 'code' };
  if (line.startsWith('|_')) return { kind: 'tree' };
  if (tableStart(line)) return { kind: 'table' };
  const pair = trimmed.slice(0, 2);
  const style = rules[pair];
  if (style && trimmed !== '...' && trimmed.endsWith(pair)) {
    const title = trimmed.slice(2, -2).trim();
    const label = /^[-=_.]*$/.test(title) ? '' : title;
    return { kind: 'rule', style, label, column: line.indexOf(label) };
  }

  const list = listMarker.exec(line);
  if (list) {
    const prefix = list[1]!;
    // A paired bold opener is inline syntax when it touches the first word.
    // With a separating space, the same symbols can start a nested list.
    let bold = false;
    if (prefix === '**' && !/\s/.test(list[2]![0]!)) {
      const tail = line.trimStart().slice(2);
      for (let cursor = 0; cursor < tail.length; cursor++) {
        if (tail[cursor] === '~') cursor++;
        else if (tail.startsWith('**', cursor)) { bold = true; break; }
      }
    }
    if (!bold) {
      const label = list[2]!.trimStart();
      return { kind: 'list', level: prefix.length, numbered: prefix[0] === '#', label, column: line.indexOf(label) };
    }
  }
  const heading = headingMarker.exec(line);
  if (heading) {
    return { kind: 'heading', level: heading[1]!.length, label: heading[2]!, column: line.indexOf(heading[2]!) };
  }
}

type InlineRuns = (value: string, row: number, column?: number, context?: RichTextContext) => RichRun[];
type TablePaint = (value: string, offset: number) => string;

function readTableRow(
  line: string, sourceLine: number, base: number, table: RichTable, runsAt: InlineRuns, paint: TablePaint,
): RichTableLine {
  let value = line.trim();
  let column = line.length - line.trimStart().length;
  const rowColor = colors.exec(value);
  let background: string | undefined;
  if (rowColor) {
    background = paint(rowColor[1]!, base + column + 2);
    // Only the opening row defines the table's border. Later row
    // and cell paint tokens cannot change the whole grid.
    if (table.rows.length === 0 && rowColor[2])
      table.border = paint(rowColor[2], base + column + rowColor[1]!.length + 3);
    value = value.slice(rowColor[0].length);
    column += rowColor[0].length;
  }

  // Split raw cells first. Creole character references can print a pipe
  // after the split, while a literal pipe is a cell delimiter.
  const tokens = value.slice(1).split('|');
  if (value.endsWith('|')) tokens.pop();
  if (tokens.length > 64)
    throw new RichTextError('Table exceeds 64 columns.', base, 'Split a wide table into smaller views.');
  if (!tokens.length) tokens.push('');
  let start = column + 1;
  const cells = tokens.map(token => {
    let content = token.trim();
    let at = start + token.length - token.trimStart().length;
    start += token.length + 1;
    const consume = (count: number) => {
      const rest = content.slice(count);
      content = rest.trimStart();
      at += count + rest.length - content.length;
    };

    const header = content.startsWith('=');
    if (header) consume(1);
    const cellColor = colors.exec(content);
    const fill = cellColor ? paint(cellColor[1]!, base + at + 2) : undefined;
    if (cellColor) consume(cellColor[0].length);
    const align = /^<([lcr])>/.exec(content);
    const alignment = align ? tableAlignment[align[1] as 'l' | 'c' | 'r'] : 'left';
    if (align) consume(align[0].length);
    const runs = runsAt(content, sourceLine, at, createRichTextContext())
      .map(run => header ? { ...run, style: { bold: true, ...run.style } } : run);
    return { runs, alignment, ...(fill && { background: fill }) };
  });
  return { sourceLine, cells, ...(background && { background }) };
}

function treeRows(entries: { indent: number; sourceLine: number; runs: RichRun[] }[]): RichTreeItem[] {
  const indents = [...new Set(entries.map(entry => entry.indent))].sort((left, right) => left - right);
  const levelOf = new Map(indents.map((indent, index) => [indent, index + 1]));
  const upcoming: number[] = [];
  const items: RichTreeItem[] = [];
  // The suffix stack only keeps depths that a later sibling can reach
  // without crossing an earlier ancestor. It stays shallow on long lists.
  for (let row = entries.length - 1; row >= 0; row--) {
    const { indent, sourceLine, runs } = entries[row]!;
    const level = levelOf.get(indent)!;
    items.push({
      sourceLine, level, runs, continues: upcoming.includes(level),
      branches: upcoming.filter(depth => depth < level),
    });
    while (upcoming.length && upcoming.at(-1)! >= level) upcoming.pop();
    upcoming.push(level);
  }
  return items.reverse();
}

/** PlantUML Creole, “Lists”, “Headings”, “Horizontal lines”, “Code”,
 * “Table” and “Tree”.
 * https://plantuml.com/creole. This display AST retains logical row
 * identities while the canonical model keeps its authored caption strings. */
export function parseRichDocument(text: string, knownFont?: RichTextContext['knownFont'],
  fontReference?: RichTextContext['fontReference'], monospacedFont?: string): RichDocument {
  const lines = text.split(/\r\n|\r|\n/);
  const controls = lines.map(lineControl);
  let offset = 0;
  const origins = lines.map(line => {
    const start = offset;
    offset += line.length + 1;
    return start;
  });
  const inline = createRichTextContext(knownFont, undefined, monospacedFont);
  const blocks: RichBlock[] = [];
  const numbers: number[] = [];
  const warnings: RichBlockWarning[] = [];
  let marked = false;

  const paint: TablePaint = (value, offset) => {
    const resolved = colorHex(value) ?? colorHex('#' + value);
    if (resolved) return resolved;
    warnings.push({
      offset,
      message: `Table color "${value}" is unknown; the native-compatible white fallback is displayed.`,
      hint: 'Use a CSS color name, bare RGB/RGBA hex or transparent. Table color markers cannot contain spaces, gradients or a second background hash.',
    });
    return '#ffffff';
  };
  const runsAt: InlineRuns = (value, row, column = 0, context = inline) => {
    try {
      context.knownFont ??= knownFont;
      context.monospacedFont ??= monospacedFont;
      if (fontReference) context.fontReference = (name, offset) => fontReference(name, origins[row]! + column + offset);
      const parsed = parseRichText(value, context);
      marked ||= parsed.marked;
      return parsed.runs.map(run => run.offset === undefined ? run : { ...run, offset: origins[row]! + column + run.offset });
    } catch (error) {
      if (!(error instanceof RichTextError)) throw error;
      throw new RichTextError(error.message, origins[row]! + column + error.offset, error.hint, error.unsupported);
    }
  };

  for (let row = 0; row < lines.length;) {
    const sourceLine = row;
    const control = controls[row];
    if (control?.kind === 'code') {
      marked = true;
      row++;
      const body: string[] = [];
      while (row < lines.length && lines[row]!.trim() !== '</code>') body.push(lines[row++]!);
      if (row < lines.length) row++;
      // A code fence uses the active paint and a fixed-width face.
      // Its source content stays literal and does not change the open stack.
      const style = { ...inline.style, bold: false, italic: false, underline: false,
        strike: false, wave: false, font: 'mono' };
      blocks.push({ kind: 'code', sourceLine, lines: body, style });
    } else if (control?.kind === 'table') {
      marked = true;
      const table: RichTable = { kind: 'table', rows: [] };
      while (controls[row]?.kind === 'table') {
        table.rows.push(readTableRow(lines[row]!, row, origins[row]!, table, runsAt, paint));
        row++;
      }
      blocks.push(table);
    } else if (control?.kind === 'tree') {
      marked = true;
      const entries: { sourceLine: number; indent: number; runs: RichRun[] }[] = [];
      for (let item = treeMarker.exec(lines[row]!); item; item = row < lines.length ? treeMarker.exec(lines[row]!) : null) {
        const indent = item[1]!.replaceAll('\t', '    ').length;
        entries.push({ sourceLine: row, indent, runs: runsAt(item[2]!, row, item[1]!.length + 2) });
        row++;
      }
      blocks.push({ kind: 'tree', items: treeRows(entries) });
    } else if (control?.kind === 'list') {
      marked = true;
      const items: RichListItem[] = [];
      while (controls[row]?.kind === 'list') {
        const current = controls[row] as Extract<Control, { kind: 'list' }>;
        if (current.level > 128) throw new RichTextError('List exceeds 128 levels.', origins[row]!,
          'Use at most 128 list markers.');
        numbers.length = current.level;
        const index = current.level - 1;
        const number = current.numbered ? numbers[index] = (numbers[index] ?? 0) + 1 : undefined;
        items.push({ sourceLine: row, level: current.level,
          ...(number !== undefined && { number }), runs: runsAt(current.label, row, current.column) });
        row++;
      }
      blocks.push({ kind: 'list', items });
    } else if (control?.kind === 'rule' || control?.kind === 'heading') {
      marked = true;
      const runs = runsAt(control.label, row, control.column);
      blocks.push(control.kind === 'rule' ? { kind: 'rule', sourceLine, style: control.style, runs }
        : { kind: 'heading', sourceLine, level: control.level, runs });
      row++;
    } else {
      row++;
      while (row < lines.length && !controls[row]) row++;
      blocks.push({ kind: 'paragraph', sourceLine, runs: runsAt(lines.slice(sourceLine, row).join('\n'), sourceLine) });
    }
  }

  return { blocks, marked, ...(warnings.length && { warnings }) };
}

export function richDocumentPlainText(text: string): string {
  const textOf = (runs: RichRun[]) => runs.map(run => run.text).join('');
  return parseRichDocument(text).blocks.flatMap(block =>
    block.kind === 'code' ? block.lines :
      block.kind === 'table' ? block.rows.map(row => row.cells.map(cell => textOf(cell.runs)).join(' | ')) :
        block.kind === 'list' || block.kind === 'tree' ? block.items.map(item => textOf(item.runs)) :
          [textOf(block.runs)],
  ).join('\n');
}
