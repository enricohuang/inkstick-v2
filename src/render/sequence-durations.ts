import type { PageBorder, SequenceDuration, SequenceEvent } from '../model.js';
import type { SequenceAnchorIndex } from '../sequence-controls.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface, Point } from './canvas.js';
import { pageBorderDash } from './page-border.js';
import { measureSequenceCaption } from './sequence-caption.js';
import { mergeStyles } from './style-merge.js';
import { drawStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { captionRowsHeight, escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';
import { excalidrawStrokePattern } from './vendor/excalidraw.js';

const fontSize = 15;
interface DurationCaption {
  event: SequenceDuration;
  captions: StyledCaptionRow[];
  lines: string[];
  labelWidth: number;
  labelHeight: number;
}

export interface DurationAnnotation extends DurationCaption {
  fromY: number;
  toY: number;
  x: number;
  labelY: number;
  column: number;
  index?: number;
  fromPage?: number;
  toPage?: number;
  continuedFrom?: boolean;
  continuedTo?: boolean;
}

/** PlantUML Sequence, “Anchors and Duration”, attaches the interval to
 * two named sending rows. Measure its caption early so a tall label has
 * room even at the first row. https://plantuml.com/sequence-diagram */
export function measureSequenceDurations(
  index: SequenceAnchorIndex, text: TextMetrics, label: (event: SequenceDuration) => string, defaults?: SequenceDuration['style'],
): DurationCaption[] {
  return index.durations.flatMap(({ event }) => {
    if (!index.anchors.has(event.from) || !index.anchors.has(event.to)) return [];
    const styled = defaults ? { ...event, style: mergeStyles([defaults, event.style]) } : event;
    const captions = measureSequenceCaption(label(event), 230, text, fontSize, styled.style?.text);
    return [{ event: styled, captions, lines: captions.map(row => row.text),
      labelWidth: Math.max(0, ...captions.map(row => row.width ?? text.measure(row.text, fontSize))),
      labelHeight: captionRowsHeight(captions) }];
  });
}

/** Pack the full measured caption envelope with its interval. Each
 * column can hold intervals whose painted ranges are disjoint. */
export function placeSequenceDurations(
  index: SequenceAnchorIndex, captions: readonly DurationCaption[],
  rows: readonly { event: SequenceEvent; y: number; page?: number }[], width: number,
): { durations: DurationAnnotation[]; width: number } {
  const positions = new Map(rows.map(row => [row.event, row]));
  const columns: { width: number; ranges: { top: number; bottom: number }[] }[] = [];
  const durations: DurationAnnotation[] = [];
  for (const caption of captions) {
    const { event, labelHeight, labelWidth } = caption;
    const from = positions.get(index.anchors.get(event.from)!.message);
    const to = positions.get(index.anchors.get(event.to)!.message);
    if (!from || !to) continue;
    const fromY = from.y, toY = to.y;
    const labelY = (fromY + toY - labelHeight) / 2;
    const top = Math.min(fromY, toY, labelY) - 12;
    const bottom = Math.max(fromY, toY, labelY + labelHeight) + 12;
    const free = columns.findIndex(slot => slot.ranges.every(range => bottom <= range.top || top >= range.bottom));
    const column = free < 0 ? columns.length : free;
    const slot = columns[column] ?? (columns[column] = { width: 0, ranges: [] });
    slot.width = Math.max(slot.width, labelWidth + 38);
    slot.ranges.push({ top, bottom });
    durations.push({ ...caption, fromY, toY, labelY, column, x: 0,
      ...(from.page !== undefined && { index: durations.length, fromPage: from.page, toPage: to.page }),
    });
  }
  const positionsX = columns.map(column => {
    const x = width + 20;
    width += column.width;
    return x;
  });
  for (const duration of durations) duration.x = positionsX[duration.column]!;
  return { durations, width: columns.length ? width + 24 : width };
}

function durationStroke(style: SequenceDuration['style'], renderer: RendererName): PageBorder | undefined {
  if (!style) return;
  const { color, line, roughness, width } = style;
  const pattern = pageBorderDash(style);
  const defaultWidth = renderer === 'excalidraw' ? 2 : pattern ? 1.8 : 1.6;
  const base = width ?? (line === 'bold' ? 4 : defaultWidth);
  // Excalidraw's named pattern uses the pen width before its default
  // dash adjustment. Explicit widths and arrays retain their authored units.
  const dash = pattern && renderer === 'excalidraw' && !style.dash
    ? excalidrawStrokePattern(line === 'dotted', base) : pattern;
  return { color, roughness, dash, width: width ?? (renderer === 'excalidraw' && dash ? base + 0.5 : base) };
}

export function drawSequenceDuration(canvas: DrawingSurface, duration: DurationAnnotation, index: number, renderer: RendererName): void {
  const { event, x, fromY, toY, continuedFrom, continuedTo } = duration;
  const key = 'sequence-duration-' + index;
  const stroke = durationStroke(event.style, renderer);
  const line = (points: Point[], side: string) => {
    if (stroke?.width !== 0) canvas.line(points, key + ':' + side, false, stroke);
  };
  canvas.group(`data-duration="${escapeXml(event.from)}:${escapeXml(event.to)}"`, () => {
    if (!continuedFrom) line([{ x: x - 7, y: fromY }, { x: x + 7, y: fromY }], 'from-cap');
    if (fromY !== toY) {
      if (!continuedTo) line([{ x: x - 7, y: toY }, { x: x + 7, y: toY }], 'to-cap');
      line([{ x, y: fromY }, { x, y: toY }], 'stem');
      const head = Math.min(9, Math.abs(toY - fromY) / 3);
      const direction = Math.sign(toY - fromY);
      for (const [end, toward, continued, side] of [
        [fromY, direction, continuedFrom, 'from'], [toY, -direction, continuedTo, 'to'],
      ] as const) if (!continued) {
        const shoulder = end + toward * head;
        line([{ x: x - head / 2, y: shoulder }, { x, y: end }, { x: x + head / 2, y: shoulder }], side + '-tip');
      }
    }
    for (const [end, continued, side] of [[fromY, continuedFrom, 'from'], [toY, continuedTo, 'to']] as const)
      if (continued) line([{ x: x - 4, y: end - 3 }, { x: x + 4, y: end + 3 }], side + '-continuation');
    let top = duration.labelY;
    const left = x + 12;
    for (const row of duration.captions) {
      if (row.appearance) drawStyledCaption(canvas, row, left, left + duration.labelWidth, top, 'left');
      else canvas.text(row.text, left, top, fontSize, 'left', { structured: row.structured });
      top += row.height ?? LINE_HEIGHT;
    }
  });
}
