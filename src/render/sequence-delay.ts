import type { PageBorder, Participant, SequenceEvent } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import { documentPaletteStroke } from './document-frame.js';
import { measureSequenceCaption } from './sequence-caption.js';
import { sequenceMutedInk } from './sequence-palette.js';
import { drawStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { captionRowsHeight, FONT_SIZE, LINE_HEIGHT, type TextMetrics } from './text.js';
import { excalidrawStrokePattern } from './vendor/excalidraw.js';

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
  inkstick: { dashWidth: 1.8, solidWidth: 1.6 },
  excalidraw: { dashWidth: 2.5, solidWidth: 2 },
};

/** PlantUML Sequence, “Style for Solid Lifeline”, uses separate normal
 * and delay stroke roles. A participant may select its own delay preset.
 * The event can replace that preset's dash pattern while retaining its
 * width and color. https://plantuml.com/sequence-diagram */
export function sequenceLifelineStroke(renderer: RendererName, participant: Participant, pause?: SequenceDelayRow): PageBorder {
  const paint = lifelinePaint[renderer];
  const normal = participant.lifelineStyle;
  const selected = participant.lifelineDelayStyle ?? normal;
  const local = pause?.event.style;
  const style = pause ? { ...selected, ...local } : normal;
  const line = style?.line;
  let dash = local?.line !== undefined && local.dash === undefined ? undefined : style?.dash;
  if (dash === undefined) {
    if (line === undefined && pause) dash = [1, 4];
    else if (line === undefined || line === 'dotted' || line === 'dashed') {
      const dotted = line === 'dotted';
      // A named Excalidraw pattern has a gap derived from the selected
      // pen. An authored dash array supplies its own distances.
      dash = renderer === 'excalidraw' ? excalidrawStrokePattern(dotted, style?.width ?? paint.solidWidth)
        : dotted ? [1, 5] : [6, 5];
    }
  }
  const dashed = dash?.some(length => length > 0);
  const boldWidth = renderer === 'excalidraw' && dashed ? 4.5 : 4;
  const width = style?.width ?? (line === 'bold' ? boldWidth : dashed ? paint.dashWidth : paint.solidWidth);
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
