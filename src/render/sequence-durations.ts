import type { SequenceDuration, SequenceEvent } from '../model.js';
import type { SequenceAnchorIndex } from '../sequence-controls.js';
import type { DrawingSurface } from './canvas.js';
import { captionRowsHeight, escapeXml, LINE_HEIGHT, measureCaptionRows, type CaptionRow, type TextMetrics } from './text.js';

const fontSize = 15;
interface DurationCaption {
  event: SequenceDuration;
  captions: CaptionRow[];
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
export function measureSequenceDurations(index: SequenceAnchorIndex, text: TextMetrics, label: (event: SequenceDuration) => string): DurationCaption[] {
  return index.durations.flatMap(({ event }) => {
    if (!index.anchors.has(event.from) || !index.anchors.has(event.to)) return [];
    const captions = measureCaptionRows(label(event), 230, text, fontSize);
    return [{ event, captions, lines: captions.map(row => row.text),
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

export function drawSequenceDuration(canvas: DrawingSurface, duration: DurationAnnotation, index: number): void {
  const { event, x, fromY, toY, continuedFrom, continuedTo } = duration;
  const key = 'sequence-duration-' + index;
  canvas.group(`data-duration="${escapeXml(event.from)}:${escapeXml(event.to)}"`, () => {
    if (!continuedFrom) canvas.line([{ x: x - 7, y: fromY }, { x: x + 7, y: fromY }], key + ':from-cap');
    if (fromY !== toY) {
      if (!continuedTo) canvas.line([{ x: x - 7, y: toY }, { x: x + 7, y: toY }], key + ':to-cap');
      canvas.line([{ x, y: fromY }, { x, y: toY }], key + ':stem');
      const head = Math.min(9, Math.abs(toY - fromY) / 3);
      const direction = Math.sign(toY - fromY);
      for (const [end, toward, continued, side] of [
        [fromY, direction, continuedFrom, 'from'], [toY, -direction, continuedTo, 'to'],
      ] as const) if (!continued) {
        const shoulder = end + toward * head;
        canvas.line([{ x: x - head / 2, y: shoulder }, { x, y: end }, { x: x + head / 2, y: shoulder }], key + ':' + side + '-tip');
      }
    }
    for (const [end, continued, side] of [[fromY, continuedFrom, 'from'], [toY, continuedTo, 'to']] as const)
      if (continued) canvas.line([{ x: x - 4, y: end - 3 }, { x: x + 4, y: end + 3 }], key + ':' + side + '-continuation');
    let top = duration.labelY;
    for (const row of duration.captions) {
      canvas.text(row.text, x + 12, top, fontSize, 'left', { structured: row.structured });
      top += row.height ?? LINE_HEIGHT;
    }
  });
}
