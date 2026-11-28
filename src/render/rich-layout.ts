import { hasRichBlock, parseRichDocument } from '../rich-blocks.js';
import { placeRichBlocks } from './rich-block-layout.js';
import type { TextFormat } from '../model.js';
import { escapeRichLiteral, parseRichText, type RichRun, type RichStyle } from '../rich-text.js';
import { fontStrokeWidth, withTextAppearance } from '../text-appearance.js';
import { FONT_SIZE, LINE_HEIGHT, monoTextMetrics, wrapMeasured, type TextMetrics } from './text.js';
import { positionTabRuns } from './text-tabs.js';

interface PlacedRun extends RichRun {
  x: number;
  width: number;
  size: number;
  baseline: number;
  face: TextMetrics;
  stroke: number;
  contrastSurface?: string;
}

export type RichPrimitive =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; stroke?: string; strokeWidth?: number; dash?: string }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; fill: string }
  | { kind: 'circle'; x: number; y: number; radius: number };

export interface RichLine {
  width: number;
  height: number;
  runs: PlacedRun[];
  kind?: 'heading' | 'list' | 'rule' | 'tree' | 'code' | 'table';
  primitives?: RichPrimitive[];
}

export interface RichLayout {
  width: number;
  marked: boolean;
  lines: RichLine[];
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const styledMetrics = new WeakMap<TextMetrics, Record<TextFormat, TextMetrics>>();

function newLines(runs: RichRun[]): RichRun[][] {
  const lines: RichRun[][] = [[]];
  for (const run of runs) {
    const parts = run.text.split(/\r\n|\r|\n/);
    for (const [index, text] of parts.entries()) {
      if (index) lines.push([]);
      if (text) lines.at(-1)!.push({ text, style: run.style });
    }
  }
  return lines;
}

function placeLine(runs: RichRun[], base: TextMetrics, size: number, defaults: RichStyle = {}): RichLine {
  let x = 0;
  let baseline = base.baseline(size);
  const placed: PlacedRun[] = [];
  for (const run of runs) {
    const style = withTextAppearance(defaults, run.style);
    // The surrounding document color follows text runs. An inline
    // hyperlink keeps its own default ink unless the span colors it.
    if (run.style.href && run.style.color === undefined) delete style.color;
    const face = style.font === 'mono' ? monoTextMetrics() : base;
    const fontSize = (style.size ?? size) * (style.script ? .8 : 1);
    const shift = style.script === 'sup' ? -size * .4 : style.script === 'sub' ? size * .2 : 0;
    const stroke = fontStrokeWidth(style, fontSize);
    const measure = (text: string) => face.measure(text, fontSize) + stroke + (style.italic ? .22 * fontSize : 0);
    const append = (text: string, left: number, width: number) => {
      placed.push({ ...run, text, style, width, x: left, size: fontSize, baseline: shift, face, stroke });
    };
    if (run.text.includes('\t')) {
      const positioned = positionTabRuns(run.text, measure, face.measure(' ', fontSize), x);
      for (const segment of positioned.runs) append(segment.text, segment.left, segment.width);
      x = positioned.end;
    } else {
      const width = measure(run.text);
      append(run.text, x, width);
      x += width;
    }
    baseline = Math.max(baseline, face.baseline(fontSize) - shift);
  }
  let height = Math.max(LINE_HEIGHT, size * 1.45);
  for (const run of placed) {
    run.baseline += baseline;
    // The font baseline anchors ink within a row. Its offset does not
    // replace line clearance, which follows the largest positioned face.
    const top = run.baseline - run.face.baseline(run.size);
    height = Math.max(height, top + run.size * 1.45);
  }
  return { width: x, height: Math.ceil(height), runs: placed };
}

function compose(value: string, face: TextMetrics, size: number, defaults?: RichStyle): RichLayout {
  const parsed = parseRichText(value);
  const lines = newLines(parsed.runs).map(line => placeLine(line, face, size, defaults));
  return { marked: parsed.marked || value.includes('\t'), width: lines.reduce((max, row) => Math.max(max, row.width), 0), lines };
}

/** A typography default can style literal text without changing its
 * display language. Use the same positioned runs for box measurement
 * and painting, including the bundled face chosen by an inline span. */
export function styledCaption(value: string, face: TextMetrics, size: number, defaults: RichStyle, structured = false, wrapWidth?: number): RichLayout {
  const block = structured ? face.richBlock?.(value, size, defaults, wrapWidth) : undefined;
  if (block) return { ...block, marked: true };
  const formatted = face.richLine?.(value, size, defaults);
  if (formatted) return { ...formatted, marked: true };
  const lines = newLines([{ text: value, style: {} }]).map(row => placeLine(row, face, size, defaults));
  return { marked: true, width: Math.max(0, ...lines.map(row => row.width)), lines };
}

/** PlantUML “Style (or CSS like style)”, MaximumWidth. Explicit zero
 * preserves authored rows and spacing. Positive limits compare advances
 * in the selected face, including synthetic emphasis and inline sizes.
 * https://plantuml.com/style-evolution */
export function wrapStyledCaption(value: string, width: number, face: TextMetrics, size: number, defaults: RichStyle): string[] {
  if (face.authoredLines) return face.authoredLines(value, width, size, defaults);
  if (width === 0) return value.split(/\r\n|\r|\n/);
  return wrapMeasured(value, width, {
    ...face, measure: text => placeLine([{ text, style: {} }], face, size, defaults).width,
  }, size);
}
/** A measured row is passed back through the same display scanner at paint
 * time. Escape literal markers so a cut or decoded entity cannot open a
 * fresh formatting span at the beginning of a continuation. */
function serializeRow(runs: RichRun[]): string {
  return runs.map(({ text, style }) => {
    const tags: [string, string][] = [];
    const add = (tag: string, argument?: string) => tags.push([argument === undefined ? '<' + tag + '>' : '<' + tag + ':' + argument + '>',
      '</' + tag + '>']);
    if ([style.bold, style.italic, style.underline, style.strike, style.wave].includes(false)) add('plain');
    if (style.bold) add('b');
    if (style.italic) add('i');
    if (style.underline) add('u', style.underlineColor);
    if (style.strike) add('s', style.strikeColor);
    if (style.wave) add('w', style.waveColor);
    if (style.color) add('color', style.color);
    if (style.background) add('back', style.background);
    if (style.size !== undefined) add('size', String(style.size));
    if (style.script) add(style.script);
    if (style.font) {
      const name = style.font.replace(/[&"<>]/g, c => '&#' + c.charCodeAt(0) + ';');
      tags.push([`<font name="${name}">`, '</font>']);
    }
    let body = escapeRichLiteral(text);
    if (style.href || style.tooltip !== undefined) {
      const href = style.href ?? '';
      const target = /[\s{]/.test(href) ? '"' + href + '"' : href;
      const tooltip = style.tooltip === undefined ? '' : '{' + style.tooltip.replace(/\n/g, '\\n') + '}';
      body = '[[' + target + tooltip + ' ' + text + ']]';
    }
    const opening = tags.map(([tag]) => tag).join('');
    const closing = tags.reverse().map(([, tag]) => tag).join('');
    return opening + body + closing;
  }).join('');
}

function grouped(units: RichRun[]): RichRun[] {
  const runs: RichRun[] = [];
  for (const part of units) {
    const last = runs.at(-1);
    if (last?.style === part.style) last.text += part.text;
    else runs.push({ ...part });
  }
  return runs;
}

function wrapLine(source: RichRun[], width: number, font: TextMetrics, size: number, defaults?: RichStyle): RichRun[][] {
  let line: RichRun[] = [];
  let word: RichRun[] = [];
  let separator: RichRun | undefined;
  const results: RichRun[][] = [];
  const flush = () => {
    results.push(grouped(line));
    line = [];
  };
  // Subtracting column padding can lose a fraction at an exact measured
  // boundary. Keep a word that fits to within font-advance precision.
  const fit = (groups: RichRun[]) => placeLine(grouped(groups), font, size, defaults).width <= width + 1e-6;
  const emitWord = () => {
    if (!word.length) return;
    const join = line.length && separator ? [separator] : [];
    const combined = [...line, ...join, ...word];
    if (fit(combined)) line = combined;
    else {
      if (line.length) flush();
      if (fit(word)) line = word;
      else for (const unit of word) {
        const extended = [...line, unit];
        if (line.length && !fit(extended)) {
          flush();
          line.push(unit);
        } else line = extended;
      }
    }
    word = [];
    separator = undefined;
  };
  for (const run of source) {
    for (const { segment } of graphemes.segment(run.text)) {
      if (segment === '\t') {
        emitWord();
        const tab = { text: segment, style: run.style };
        if (line.length && !fit([...line, tab])) flush();
        line.push(tab);
        separator = undefined;
      } else if (/^\s+$/.test(segment) && (run.style.font ?? defaults?.font) !== 'mono') {
        emitWord();
        separator ??= { text: ' ', style: run.style };
      } else word.push({ text: segment, style: run.style });
    }
  }
  emitWord();
  flush();
  return results;
}

export function formattedTextMetrics(base: TextMetrics, format: TextFormat): TextMetrics {
  const cached = styledMetrics.get(base);
  if (cached) return cached[format];
  const plain: TextMetrics = { ...base, forFormat: target => formattedTextMetrics(base, target) };
  const richLine = (value: string, size = FONT_SIZE, defaults?: RichStyle) => compose(value, base, size, defaults);
  const richBlock = (value: string, size = FONT_SIZE, defaults?: RichStyle, wrapWidth = 0): RichLayout | undefined => {
    if (!hasRichBlock(value)) return;
    const document = parseRichDocument(value);
    const shape = (runs: RichRun[], rowSize = size, rowDefaults = defaults) => placeLine(runs, base, rowSize, rowDefaults);
    const lines = placeRichBlocks(document, size, shape, (runs, rowSize = size, width = wrapWidth) => {
      const rows = newLines(runs);
      return (width ? rows.flatMap(row => wrapLine(row, width, base, rowSize, defaults)) : rows)
        .map(row => shape(row, rowSize));
    }, wrapWidth);
    const width = lines.reduce((max, row) => Math.max(max, row.width), 0);
    return { marked: document.marked, lines, width };
  };
  const creole: TextMetrics = {
    ...plain, richLine, richBlock,
    measure(value, size) { return richLine(value, size).width; },
    authoredLines(value, width, size, defaults) {
      const parsed = parseRichText(value);
      if (!defaults && !parsed.marked) return wrapMeasured(value, width, base, size);
      const lines = newLines(parsed.runs);
      if (width === 0) return lines.map(serializeRow);
      return lines.flatMap(line => wrapLine(line, width, base, size, defaults)).map(serializeRow);
    },
  };
  const variants = { plain, creole };
  styledMetrics.set(base, variants);
  return variants[format];
}
