import type { PageBorder, SequenceEvent } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import { documentPaletteStroke } from './document-frame.js';
import { measureSequenceCaption } from './sequence-caption.js';
import { sequenceMutedInk } from './sequence-palette.js';
import { drawStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { captionRowsHeight, FONT_SIZE, LINE_HEIGHT, type TextMetrics } from './text.js';

export interface SequenceDelayRow {
  event: Extract<SequenceEvent, { type: 'delay' }>;
  y: number;
  delayEnd: number;
  lines: string[];
  captions: StyledCaptionRow[];
  captionWidth: number;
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
  const captions = measureSequenceCaption(label, width - 160, text, FONT_SIZE, event.style?.text);
  const delayEnd = y + Math.max(64, captionRowsHeight(captions) + 24);
  const captionWidth = Math.max(0, ...captions.map(row => row.width ?? text.measure(row.text, FONT_SIZE)));
  return { event, y, delayEnd, captions, captionWidth, lines: captions.map(row => row.text) };
}

export function drawSequenceDelay(canvas: DrawingSurface, row: SequenceDelayRow, width: number, renderer: RendererName): void {
  canvas.group('data-event="delay"', () => {
    let top = row.y;
    const left = (width - row.captionWidth) / 2;
    for (const caption of row.captions) {
      drawStyledCaption(canvas, caption, left, left + row.captionWidth, top, 'center', undefined,
        { color: sequenceMutedInk[renderer], halo: true });
      top += caption.height ?? LINE_HEIGHT;
    }
  });
}

const lifelinePaint = {
  inkstick: { dashed: [6, 5], dotted: [1, 5], dashWidth: 1.8, solidWidth: 1.6 },
  excalidraw: { dashed: [8, 10], dotted: [1, 7], dashWidth: 2.5, solidWidth: 2 },
};

export function sequenceDelayStroke(renderer: RendererName, pause?: SequenceDelayRow): PageBorder {
  const paint = lifelinePaint[renderer];
  const style = pause?.event.style;
  const line = style?.line;
  const dash = style?.dash ?? (line === 'dotted' ? paint.dotted : !pause || line === 'dashed' ? paint.dashed
    : line === undefined ? [1, 4] : undefined);
  const width = style?.width ?? (line === 'bold' ? 4 : dash?.some(length => length > 0) ? paint.dashWidth : paint.solidWidth);
  // The paused segment receives the scalar line color. Its centered
  // caption has its own foreground and page contrast.
  const color = style?.color === undefined ? sequenceMutedInk[renderer] : documentPaletteStroke(style.color, renderer);
  return { color, width, dash, roughness: style?.roughness };
}

/** Delays split the already clipped Lifeline range into adjacent paint
 * intervals. Execution bounds and participant birth or termination stay
 * in the interaction layout. PlantUML Sequence, “Style for Solid Lifeline”.
 * https://plantuml.com/sequence-diagram */
export function* sequenceDelaySegments(start: number, end: number, delays: readonly SequenceDelayRow[]):
  Generator<{ start: number; end: number; pause?: SequenceDelayRow }> {
  let cursor = start;
  for (const row of delays) {
    if (row.y >= end) break;
    const lower = Math.max(cursor, row.y), upper = Math.min(end, row.delayEnd);
    if (upper <= lower) continue;
    if (cursor < lower) yield { start: cursor, end: lower };
    yield { start: lower, end: upper, pause: row };
    cursor = upper;
  }
  if (cursor < end) yield { start: cursor, end };
}
