import { createRichTextContext, parseRichText, RichTextError, type RichRun, type RichStyle } from './rich-text.js';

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
export type RichBlock = RichParagraph | RichHeading | RichRule | RichList | RichCode;
export interface RichDocument { blocks: RichBlock[]; marked: boolean }

const rules: Readonly<Record<string, RichRule['style']>> = { '--': 'solid', '==': 'double', '__': 'strong', '..': 'dotted' };
const listMarker = /^\s*([*#]+)([^*#\s].*|\s+\S.*)$/;
const headingMarker = /^\s*(=+)\s*(\S.*)$/;

type Control =
  | { kind: 'code' }
  | { kind: 'rule'; style: RichRule['style']; label: string; column: number }
  | { kind: 'heading'; level: number; label: string; column: number }
  | { kind: 'list'; level: number; numbered: boolean; label: string; column: number };

function lineControl(line: string): Control | undefined {
  const trimmed = line.trim();
  if (trimmed === '<code>') return { kind: 'code' };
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

/** PlantUML Creole, “Lists”, “Headings”, “Horizontal lines” and “Code”.
 * https://plantuml.com/creole. This display AST retains logical row
 * identities while the canonical model keeps its authored caption strings. */
export function parseRichDocument(text: string): RichDocument {
  const lines = text.split(/\r\n|\r|\n/);
  const controls = lines.map(lineControl);
  let offset = 0;
  const origins = lines.map(line => {
    const start = offset;
    offset += line.length + 1;
    return start;
  });
  const inline = createRichTextContext();
  const blocks: RichBlock[] = [];
  const numbers: number[] = [];
  let marked = false;

  const runsAt = (value: string, row: number, column = 0) => {
    try {
      const parsed = parseRichText(value, inline);
      marked ||= parsed.marked;
      return parsed.runs;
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

  return { blocks, marked };
}

export function richDocumentPlainText(text: string): string {
  const textOf = (runs: RichRun[]) => runs.map(run => run.text).join('');
  return parseRichDocument(text).blocks.flatMap(block =>
    block.kind === 'code' ? block.lines : block.kind === 'list' ? block.items.map(item => textOf(item.runs))
      : [textOf(block.runs)],
  ).join('\n');
}
