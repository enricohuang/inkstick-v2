import type { SequenceEvent } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import { sequenceMutedInk } from './sequence-palette.js';
import { captionRowsHeight, FONT_SIZE, LINE_HEIGHT, measureCaptionRows, type CaptionRow, type TextMetrics } from './text.js';

export interface SequenceDelayRow {
  event: Extract<SequenceEvent, { type: 'delay' }>;
  y: number;
  delayEnd: number;
  lines: string[];
  captions: CaptionRow[];
  index?: number;
  page?: number;
}

/** PlantUML Sequence, “Delay”. The caption reserves a display interval
 * across the whole body. UML 2.5.1 §17.3.4.1 retains one continuous
 * Lifeline through that interval regardless of the change in line paint.
 * https://plantuml.com/sequence-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function measureSequenceDelay(
  event: SequenceDelayRow['event'], y: number, width: number, text: TextMetrics, label = event.label,
): SequenceDelayRow {
  const captions = measureCaptionRows(label, width - 160, text, FONT_SIZE);
  const delayEnd = y + Math.max(64, captionRowsHeight(captions) + 24);
  return { event, y, delayEnd, captions, lines: captions.map(row => row.text) };
}

export function drawSequenceDelay(canvas: DrawingSurface, row: SequenceDelayRow, width: number, renderer: RendererName): void {
  canvas.group('data-event="delay"', () => {
    let top = row.y;
    for (const caption of row.captions) {
      canvas.text(caption.text, width / 2, top, FONT_SIZE, 'center', {
        structured: caption.structured, typography: {}, textPaint: { color: sequenceMutedInk[renderer] }, halo: true,
      });
      top += caption.height ?? LINE_HEIGHT;
    }
  });
}

/** Delays split the already clipped Lifeline range into adjacent paint
 * intervals. Execution bounds and participant birth or termination stay
 * in the interaction layout. PlantUML Sequence, “Style for Solid Lifeline”.
 * https://plantuml.com/sequence-diagram */
export function* sequenceDelaySegments(start: number, end: number, delays: readonly SequenceDelayRow[]):
  Generator<{ start: number; end: number; delayed: boolean }> {
  let cursor = start;
  for (const row of delays) {
    if (row.y >= end) break;
    const lower = Math.max(cursor, row.y), upper = Math.min(end, row.delayEnd);
    if (upper <= lower) continue;
    if (cursor < lower) yield { start: cursor, end: lower, delayed: false };
    yield { start: lower, end: upper, delayed: true };
    cursor = upper;
  }
  if (cursor < end) yield { start: cursor, end, delayed: false };
}
