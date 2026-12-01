import type { TextFormat } from '../model.js';
import type { ArrowMarker, Canvas, Point } from './canvas.js';
import { arrowHeadGeometry, type ArrowHeadGeometry } from './arrow-head-geometry.js';
import { brailleCaptionLines } from './braille-caption.js';
import { TerminalCanvas, cellHeight, cellWidth, east, north, south, west } from './terminal-canvas.js';

const dotSpacing = 3.5;
const dotLimit = 250_000;

class DotSurface {
  private readonly output: string[] = [];
  private count = 0;

  dot(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError('Braille coordinates must be finite.');
    if (++this.count > dotLimit)
      throw new RangeError('Braille output exceeds 250000 dots. Split the diagram into pages or smaller documents.');
    this.output.push(`<circle cx="${Number(x.toFixed(3))}" cy="${Number(y.toFixed(3))}" r="0.95"/>`);
  }

  line(points: readonly Point[]): void {
    for (let index = 1; index < points.length; index++) {
      const a = points[index - 1]!, b = points[index]!;
      const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / dotSpacing));
      for (let step = 0; step <= count; step++) {
        const position = step / count;
        this.dot(a.x + (b.x - a.x) * position, a.y + (b.y - a.y) * position);
      }
    }
  }

  polygon(points: readonly Point[], fill = false): void {
    this.line([...points, points[0]!]);
    if (!fill) return;
    const xs = points.map(point => point.x);
    const ys = points.map(point => point.y);
    for (let y = Math.min(...ys) + 2; y < Math.max(...ys); y += dotSpacing) {
      for (let x = Math.min(...xs) + 2; x < Math.max(...xs); x += dotSpacing) {
        // The even-odd crossing rule also fills the two wings of a notched head.
        let inside = false;
        for (let index = 0; index < points.length; index++) {
          const a = points[index]!, b = points[(index + 1) % points.length]!;
          if ((a.y > y) !== (b.y > y) && x < a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)) inside = !inside;
        }
        if (inside) this.dot(x, y);
      }
    }
  }

  ellipse({ x, y }: Point, width: number, height: number, filled = false): void {
    const rx = width / 2, ry = height / 2;
    this.line(Array.from({ length: 25 }, (_, index) => {
      const angle = Math.PI * index / 12;
      return { x: x + rx * Math.cos(angle), y: y + ry * Math.sin(angle) };
    }));
    if (!filled) return;
    for (let py = y - ry + 2; py < y + ry; py += dotSpacing) {
      for (let px = x - rx + 2; px < x + rx; px += dotSpacing) {
        if (((px - x) / rx) ** 2 + ((py - y) / ry) ** 2 < 1) this.dot(px, py);
      }
    }
  }

  group(attributes: string, draw: () => void): void {
    this.output.push(`<g ${attributes}>`);
    draw();
    this.output.push('</g>');
  }

  svg(): string { return this.output.join(''); }
}

/** Unicode 16.0 §21.1.1 orders the six core dots down each column.
 * Dots seven and eight extend the cell below those columns.
 * https://www.unicode.org/versions/Unicode16.0.0/core-spec/chapter-21/ */
const dotPositions = [[2, 2], [2, 6], [2, 10], [6, 2], [6, 6], [6, 10], [2, 14], [6, 14]] as const;

type StoredHead = { plan: ArrowHeadGeometry; offset: Point };

export class BrailleCanvas extends TerminalCanvas {
  private readonly heads: StoredHead[] = [];

  constructor(private readonly formatForCaption: TextFormat) { super('utxt'); }

  override text(value: string, x: number, y: number, size?: number, align?: 'left' | 'center' | 'right',
    options: { textFormat?: TextFormat } = {}): void {
    const lines = brailleCaptionLines(value, options.textFormat ?? this.formatForCaption);
    super.text(lines.join('\n'), x, y, size, align);
  }

  override arrow(points: Point[], marker: ArrowMarker, key: string, dashed = false,
    style?: Parameters<Canvas['arrow']>[4], sourceMarker?: ArrowMarker, sketchHeads = false): void {
    // Head tips stay in the measured connector geometry. Rounding them
    // through the cell grid can flip short half-arrows or crowd a diamond.
    const { heads, route } = arrowHeadGeometry(points, marker, sourceMarker, sketchHeads, style?.headColor === 'none');
    if (style?.width !== 0) super.line(route, key, dashed, style);
    const offset = this.translated({ x: 0, y: 0 });
    this.heads.push(...heads.map(plan => ({ plan, offset })));
  }

  svg(width: number, height: number): string {
    this.viewport(width, height);
    const surface = new DotSurface();
    this.visitCells((column, row, cell) => {
      if (cell.continuation) return;
      const x = column * cellWidth, y = row * cellHeight;
      const center = { x: x + cellWidth / 2, y: y + cellHeight / 2 };
      if (cell.caption !== undefined) {
        const mask = cell.caption.charCodeAt(0) - 0x2800;
        if (mask >= 0 && mask <= 255) surface.group(`data-braille-cell="${mask}" data-column="${column}" data-row="${row}"`, () => {
          dotPositions.forEach(([dx, dy], index) => { if (mask & (1 << index)) surface.dot(x + dx, y + dy); });
        });
        return;
      }
      const symbol = cell.symbol;
      if (symbol === 'o' || symbol === '●') surface.ellipse(center, 7, 10, symbol === '●');
      const diagonal = symbol === '/' || symbol === '\\' ? symbol : cell.diagonal;
      if (!cell.stroke || symbol !== undefined) {
        if (diagonal) surface.line([{ x: x + 1, y: y + (diagonal === '/' ? 14 : 2) },
          { x: x + 9, y: y + (diagonal === '/' ? 2 : 14) }]);
        return;
      }
      const horizontal = (cell.stroke & (north | south)) === 0;
      const vertical = (cell.stroke & (east | west)) === 0;
      if (!cell.solid && (horizontal && column % 2 === 0 || vertical && row % 2 === 0)) return;
      const contacts = [[north, { x: center.x, y }], [east, { x: x + cellWidth, y: center.y }],
        [south, { x: center.x, y: y + cellHeight }], [west, { x, y: center.y }]] as const;
      for (const [direction, endpoint] of contacts) {
        if (cell.stroke & direction) surface.line([center, endpoint]);
      }
    });
    for (const head of this.heads) this.paintHead(surface, head);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" data-png-presentation="braille">` +
      `<rect width="100%" height="100%" fill="#ffffff"/><g fill="#000000">${surface.svg()}</g></svg>`;
  }

  private paintHead(surface: DotSurface, { plan, offset }: StoredHead): void {
    const move = (point: Point): Point => ({ x: point.x + offset.x, y: point.y + offset.y });
    const tip = move(plan.tip);
    const kind = plan.marker;
    surface.group(`data-braille-marker="${kind}" data-tip-x="${tip.x}" data-tip-y="${tip.y}"`, () => {
      if ('head' in plan) {
        for (const part of plan.head.parts) {
          if (part.kind === 'circle') surface.ellipse(move(part.center), part.diameter, part.diameter, part.filled);
          else if (part.kind === 'outline') surface.polygon(part.points.map(move));
          else surface.line(part.points.map(move));
        }
        return;
      }
      const vertices = plan.vertices.map(move);
      if (kind === 'open') surface.line(vertices);
      else if (kind === 'non-navigable') {
        surface.line(vertices.slice(0, 2));
        surface.line(vertices.slice(2));
      } else surface.polygon(vertices, kind.endsWith('-filled') || kind.endsWith('-notched'));
      if (plan.stem) surface.line(plan.stem.map(move));
      for (const point of plan.dots ?? []) {
        const dot = move(point);
        surface.dot(dot.x, dot.y);
      }
    });
  }
}
