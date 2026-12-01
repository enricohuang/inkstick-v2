import type { BoxCorners, CornerBox } from './corners.js';
import type { ArrowHeadColor, BackgroundPaint, FrameStyle, Hyperlink, PageBorder, TextFormat } from '../model.js';
import { parseRichDocument } from '../rich-blocks.js';
import type { RichRun } from '../rich-text.js';
import type { ArrowMarker, CylinderBounds, DrawingSurface, Marker, Point } from './canvas.js';
import { pageBorderDash, type PageBorderLayout } from './page-border.js';
import { documentFramePaint, visibleFrameStroke } from './document-frame.js';
import { documentOutlineSamples } from './flowchart-document.js';
import type { TextMetrics } from './text.js';
import { maxTerminalCells, maxTerminalColumns, maxTerminalRows, terminalCaption, terminalGraphemes, terminalWidth } from './terminal-width.js';

// PlantUML's public ASCII Art guide names atxt and utxt. Both carry UTF-8
// labels here. The format selection changes the drawing glyphs.
export const textExportFormats = ['atxt', 'utxt'] as const;
export type TextExportFormat = typeof textExportFormats[number];

export const cellWidth = 10;
export const cellHeight = 16;
export const north = 1, east = 2, south = 4, west = 8;
const upright = north | south, across = east | west;
const joints = [' ', '│', '─', '└', '│', '│', '┌', '├', '─', '┘', '─', '┴', '┐', '┤', '┬', '┼'];
// PlantUML ASCII Art, “Unicode”, distinguishes the ASCII and Unicode
// format names. Inkstick projects these endpoint shapes into one cell.
// https://plantuml.com/ascii-art
const terminalHeads: Readonly<Partial<Record<Marker, Readonly<Record<TextExportFormat, string>>>>> = {
  diamond: { atxt: 'o', utxt: '◇' },
  'diamond-filled': { atxt: '*', utxt: '◆' },
  square: { atxt: '#', utxt: '□' },
  'encircled-plus': { atxt: '+', utxt: '⊕' },
  'crow-foot': { atxt: 'Y', utxt: 'Y' },
  'circle-filled': { atxt: '*', utxt: '●' },
  'non-navigable': { atxt: 'X', utxt: 'X' },
};
const hasDashGap = (dash: readonly number[] | undefined) =>
  dash?.some((length, index) => length > 0 && (dash.length % 2 !== 0 || index % 2 !== 0));
function structuredCaption(value: string): string {
  const content = (runs: RichRun[]) => runs.map(run => {
    if (run.math) return `[${run.math.syntax}: ${run.math.source}]`;
    if (run.qrcode) return `[QR: ${run.qrcode.source}]`;
    return run.text;
  }).join('');
  return parseRichDocument(value).blocks.flatMap(block => {
    switch (block.kind) {
      case 'code': return block.lines;
      case 'table': return block.rows.map(row => row.cells.map(cell => content(cell.runs)).join(' | '));
      case 'list': return block.items.map(item =>
        '  '.repeat(item.level) + (item.number === undefined ? '* ' : item.number + '. ') + content(item.runs));
      case 'tree': return block.items.map(item => '  '.repeat(item.level) + '|_ ' + content(item.runs));
      default: return [content(block.runs)];
    }
  }).join('\n');
}

export const terminalLines = (value: string, format: TextFormat) =>
  terminalCaption(format === 'creole' ? structuredCaption(value) : value).split(/\r\n|\r|\n/);

function makeTerminalMetrics(format: TextFormat): TextMetrics {
  return {
    family: 'terminal cells',
    embeddedFont: '',
    terminal: true,
    forFormat: terminalTextMetrics,
    // Measured rows carry printable text. The caption painter interprets
    // that row's display markers again, including markup in link labels.
    authoredLines: value => terminalLines(value, format),
    measure: value => terminalLines(value, format).reduce((width, line) => Math.max(width, terminalWidth(line)), 0) * cellWidth,
    baseline: () => cellHeight,
  };
}
const terminalVariants = { plain: makeTerminalMetrics('plain'), creole: makeTerminalMetrics('creole') };
export function terminalTextMetrics(format: TextFormat): TextMetrics {
  return terminalVariants[format];
}

export interface CellViewport extends Point {
  width: number;
  height: number;
}

interface Cell {
  stroke: number;
  solid: boolean;
  diagonal?: '/' | '\\';
  symbol?: string;
  caption?: string;
  continuation?: boolean;
}

function enforceExtent(columns: number, rows: number): void {
  if (columns > maxTerminalColumns || rows > maxTerminalRows || columns * rows > maxTerminalCells)
    throw new RangeError(`Terminal exports are limited to ${maxTerminalColumns} columns, ${maxTerminalRows} rows and ${maxTerminalCells} cells.`);
}

export class TerminalCanvas implements DrawingSurface {
  private readonly rows = new Map<number, Map<number, Cell>>();
  private origin: Point = { x: 0, y: 0 };
  private left = Infinity;
  private right = -Infinity;
  private top = Infinity;
  private bottom = -Infinity;
  readonly reflowed = new Set<string>();

  constructor(private readonly format: TextExportFormat, private readonly textFormat: TextFormat = 'plain') {}

  link(_link: Hyperlink | undefined, draw: () => void): void {
    draw();
  }

  withLinkSurface(_surface: BackgroundPaint | undefined, draw: () => void): void {
    draw();
  }

  protected translated(point: Point): Point {
    return { x: point.x + this.origin.x, y: point.y + this.origin.y };
  }

  private point(point: Point): Point {
    const position = this.translated(point);
    const x = Math.round(position.x / cellWidth);
    const y = Math.round(position.y / cellHeight);
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) ||
        Math.abs(x) > maxTerminalColumns || Math.abs(y) > maxTerminalRows)
      throw new RangeError('Terminal coordinates exceed the surface bounds.');
    return { x, y };
  }

  private cell(x: number, y: number): Cell {
    this.left = Math.min(this.left, x);
    this.right = Math.max(this.right, x);
    this.top = Math.min(this.top, y);
    this.bottom = Math.max(this.bottom, y);
    enforceExtent(this.right - this.left + 1, this.bottom - this.top + 1);

    let row = this.rows.get(y);
    if (!row) this.rows.set(y, row = new Map());
    let cell = row.get(x);
    if (!cell) row.set(x, cell = { stroke: 0, solid: false });
    return cell;
  }

  private symbol(point: Point, glyph: string): void {
    const { x, y } = this.point(point);
    this.cell(x, y).symbol = glyph;
  }

  group(_attributes: string, draw: () => void): void { draw(); }

  translate(x: number, y: number, draw: () => void): void {
    const previous = this.origin;
    this.origin = { x: previous.x + x, y: previous.y + y };
    try { draw(); } finally { this.origin = previous; }
  }

  line(points: Point[], _key: string, dashed = false, style?: FrameStyle): void {
    if (style?.dash !== undefined || style?.line !== undefined) dashed = hasDashGap(pageBorderDash(style)) ?? false;
    for (let index = 1; index < points.length; index++) {
      const from = this.point(points[index - 1]!);
      const to = this.point(points[index]!);
      const dx = to.x - from.x, dy = to.y - from.y;
      enforceExtent(Math.abs(dx) + 1, Math.abs(dy) + 1);
      const steps = Math.max(Math.abs(dx), Math.abs(dy));
      let previous = from;
      for (let step = 1; step <= steps; step++) {
        const x = Math.round(from.x + dx * step / steps), y = Math.round(from.y + dy * step / steps);
        const start = this.cell(previous.x, previous.y), end = this.cell(x, y);
        if (x === previous.x) {
          start.stroke |= y > previous.y ? south : north;
          end.stroke |= y > previous.y ? north : south;
        } else if (y === previous.y) {
          start.stroke |= x > previous.x ? east : west;
          end.stroke |= x > previous.x ? west : east;
        } else {
          start.diagonal = end.diagonal = (x - previous.x) * (y - previous.y) > 0 ? '\\' : '/';
        }
        start.solid ||= !dashed;
        end.solid ||= !dashed;
        previous = { x, y };
      }
    }
  }

  arrow(
    points: Point[], marker: ArrowMarker, key: string, dashed?: boolean,
    style?: PageBorder & { headColor?: ArrowHeadColor }, sourceMarker?: ArrowMarker,
  ): void {
    this.line(points, key, dashed);
    if (style?.headColor === 'none') return;
    const drawHead = (route: Point[], head: ArrowMarker) => {
      const tip = route[0];
      const shape = typeof head === 'string' ? head : head.marker;
      if (!tip || shape === 'none') return;
      const inside = route.find(point => point.x !== tip.x || point.y !== tip.y);
      if (!inside) return;
      const dx = tip.x - inside.x, dy = tip.y - inside.y;
      const direction = Math.abs(dx) >= Math.abs(dy) ? dx > 0 ? '>' : '<' : dy > 0 ? 'v' : '^';
      const glyph = terminalHeads[shape]?.[this.format] ?? direction;
      this.symbol(tip, glyph);
    };
    if (sourceMarker) drawHead(points, sourceMarker);
    drawHead([...points].reverse(), marker);
  }

  rectangle(x: number, y: number, width: number, height: number, key: string, dashed = false): void {
    const right = x + width, bottom = y + height;
    this.line([{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }, { x, y }], key, dashed);
  }

  cross(center: Point): void {
    this.symbol(center, this.format === 'utxt' ? '×' : 'x');
  }

  associationCross(tip: Point): void {
    this.symbol(tip, terminalHeads['non-navigable']![this.format]);
  }

  frameFill(): void {}

  pageOutline(border: PageBorderLayout, sheetWidth: number, sheetHeight: number): void {
    // Use cell extents for the four outside edges. Rounding the SVG
    // stroke center can otherwise add a column just beyond the viewport.
    const width = Math.max(0, (Math.ceil(sheetWidth / cellWidth) - 1) * cellWidth);
    const height = Math.max(0, (Math.ceil(sheetHeight / cellHeight) - 1) * cellHeight);
    this.rectangle(0, 0, width, height, 'document:page-border', hasDashGap(pageBorderDash(border.style)));
  }

  documentFrame(x: number, y: number, width: number, height: number, role: string, style: FrameStyle = {}): void {
    if (visibleFrameStroke(documentFramePaint(style, role === 'legend', 'inkstick').stroke)) {
      this.rectangle(x, y, width, height, 'document:' + role, hasDashGap(pageBorderDash(style)));
    }
  }

  roundedRectangle(x: number, y: number, width: number, height: number, _radius: number, key: string): void {
    this.rectangle(x, y, width, height, key);
  }

  flowchartDocument(box: CornerBox, key: string): void {
    this.outline(documentOutlineSamples(box), key);
  }

  cylinder({ x, y, width, height, axis, cap }: CylinderBounds, key: string): void {
    this.roundedRectangle(x, y, width, height, cap / 2, `${key}:body`);
    const vertical = axis === 'vertical';
    const capWidth = vertical ? width : cap, capHeight = vertical ? cap : height;
    this.ellipse({ x: vertical ? x + width / 2 : x + width - cap / 2, y: y + capHeight / 2 },
      capWidth, capHeight, `${key}:cap`);
  }

  // The terminal grid carries the owner glyph and connector cells.
  symbolShadow(): void {}

  clipBox(_box: CornerBox, _corners: BoxCorners, draw: () => void): void { draw(); }

  inkRectangle(x: number, y: number, width: number, height: number): void {
    this.rectangle(x, y, width, height, '');
  }

  ellipse(center: Point, width: number, height: number, key: string, solidInk = false): void {
    if (width <= 14 && height <= 16) {
      this.symbol(center, solidInk && this.format === 'utxt' ? '●' : 'o');
      return;
    }
    const left = center.x - width / 2, right = center.x + width / 2;
    const top = center.y - height / 2, bottom = center.y + height / 2;
    this.rectangle(left, top, width, height, key);
    this.symbol({ x: left, y: top }, '/');
    this.symbol({ x: right, y: top }, '\\');
    this.symbol({ x: right, y: bottom }, '/');
    this.symbol({ x: left, y: bottom }, '\\');
  }

  arc(from: Point, to: Point, _radius: number, key: string): void {
    this.line([from, to], key);
  }

  outline(points: Point[], key: string): void {
    if (points.length) this.line([...points, points[0]!], key);
  }

  tabbedFrame(x: number, y: number, width: number, height: number, tab: number, key: string): void {
    this.outline([
      { x, y }, { x: x + tab, y }, { x: x + tab + 10, y: y + 18 },
      { x: x + width, y: y + 18 }, { x: x + width, y: y + height }, { x, y: y + height },
    ], key);
  }

  visibilityIcon(x: number, y: number, size: number, visibility: 'public' | 'private' | 'protected' | 'package'): void {
    this.symbol({ x: x + size / 2, y }, { public: '+', private: '-', protected: '#', package: '~' }[visibility]);
  }

  text(
    value: string, x: number, top: number, _size?: number, align: 'left' | 'center' | 'right' = 'center',
    options: { textFormat?: TextFormat } = {},
  ): void {
    for (const [index, caption] of terminalLines(value, options.textFormat ?? this.textFormat).entries()) {
      const width = terminalWidth(caption);
      if (!width) continue;
      enforceExtent(width, 1);
      const adjustment = align === 'left' ? 0 : align === 'right' ? width : width / 2;
      const start = this.point({ x: x - adjustment * cellWidth, y: top + index * cellHeight });
      const band = Array.from({ length: width }, (_, offset) => start.x + offset);
      // A rounded label origin may lie on its own box border. Move it
      // inside, then reserve its entire span before placing any graphemes.
      const current = this.rows.get(start.y);
      if (band.filter(column => ((current?.get(column)?.stroke ?? 0) & across) !== 0).length > width / 2)
        start.y++;
      const occupied = () => band.some(column => {
        const cell = this.rows.get(start.y)?.get(column);
        return cell?.caption !== undefined || cell?.continuation;
      });
      if (occupied()) {
        this.reflowed.add(caption);
        do { start.y++; } while (occupied());
      }
      let column = start.x;
      for (const cluster of terminalGraphemes(caption)) {
        if (!cluster.width) continue;
        this.cell(column, start.y).caption = cluster.text;
        if (cluster.width === 2) this.cell(column + 1, start.y).continuation = true;
        column += cluster.width;
      }
    }
  }

  private glyph(cell: Cell | undefined, x: number, y: number): string {
    if (!cell) return ' ';
    if (cell.continuation) return '';
    if (cell.caption !== undefined) return cell.caption;
    if (cell.symbol !== undefined) return cell.symbol;
    if (!cell.stroke) return cell.diagonal ?? ' ';
    const horizontal = (cell.stroke & upright) === 0;
    const vertical = (cell.stroke & across) === 0;
    if (!cell.solid && (horizontal ? x % 2 === 0 : vertical && y % 2 === 0)) return ' ';
    return this.format === 'utxt' ? joints[cell.stroke]! : horizontal ? '-' : vertical ? '|' : '+';
  }

  protected visitCells(visit: (column: number, row: number, cell: Readonly<Cell>) => void): void {
    for (const [row, columns] of this.rows) {
      for (const [column, cell] of columns) visit(column, row, cell);
    }
  }

  viewport(width: number, height: number): CellViewport {
    const x = Math.min(0, this.left), y = Math.min(0, this.top);
    const columns = Math.max(1, Math.ceil(width / cellWidth), this.right + 1) - x;
    const rows = Math.max(1, Math.ceil(height / cellHeight), this.bottom + 1) - y;
    enforceExtent(columns, rows);
    return { x, y, width: columns, height: rows };
  }

  output(view?: CellViewport): { text: string; columns: number; rows: number } {
    const left = view ? Math.max(this.left, view.x) : this.left;
    const top = view ? Math.max(this.top, view.y) : this.top;
    const right = view ? Math.min(this.right, view.x + view.width - 1) : this.right;
    const bottom = view ? Math.min(this.bottom, view.y + view.height - 1) : this.bottom;
    const lines: string[] = [];
    for (let y = top; y <= bottom; y++) {
      const row = this.rows.get(y);
      let line = '';
      for (let x = left; x <= right; x++) {
        const cell = row?.get(x);
        // A cut through a two-cell span preserves the blank column on each
        // side. Emitting either part would shift every later glyph in the row.
        if (x === left && cell?.continuation || x === right && row?.get(x + 1)?.continuation)
          line += ' ';
        else line += this.glyph(cell, x, y);
      }
      lines.push(line.trimEnd());
    }
    while (lines.length && !lines[0]) lines.shift();
    while (lines.length && !lines.at(-1)) lines.pop();
    const indent = lines.reduce((least, line) => line ? Math.min(least, /^ */.exec(line)![0].length) : least, maxTerminalColumns);
    const trimmed = lines.filter((line, index) => line || lines[index - 1]).map(line => line.slice(indent));
    // Compact repeated empty and Lifeline-only bands without removing
    // a caption, an endpoint or a junction row.
    for (let index = trimmed.length - 2; index > 0; index--) {
      if (/^[ │|]*$/.test(trimmed[index]!) && trimmed[index] === trimmed[index - 1] && trimmed[index] === trimmed[index + 1])
        trimmed.splice(index, 1);
    }
    return {
      text: trimmed.join('\n') + '\n',
      columns: trimmed.reduce((widest, line) => Math.max(widest, terminalWidth(line)), 0),
      rows: trimmed.length,
    };
  }
}
