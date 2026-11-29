import type { SequenceNote } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import { documentFramePaint, documentPaletteStroke } from './document-frame.js';
import { LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

export interface SequenceNoteRow {
  event: SequenceNote;
  y: number;
  bounds: { x: number; width: number; height: number };
  lines: string[];
  index?: number;
  page?: number;
}

const noteTextInset = 36;

export function sequenceSideNoteWidth(label: string, text: TextMetrics): number {
  return Math.max(100, ...wrapMeasured(label, 230, text).map(line => text.measure(line) + noteTextInset));
}

/** PlantUML Sequence, "Some other notes" and "Note over all
 * participants [across]". The covered header extents give the note
 * one body width, including when the list is authored right to left.
 * https://plantuml.com/sequence-diagram */
export function measureSequenceNote(
  event: SequenceNote, x: number, width: number, y: number, text: TextMetrics, displayLabel = event.label,
): SequenceNoteRow {
  const lines = wrapMeasured(displayLabel, width - noteTextInset, text);
  return { event, y, bounds: { x, width, height: lines.length * LINE_HEIGHT + 24 }, lines };
}

/** PlantUML Sequence, "Changing notes shape [hnote, rnote]". Every
 * outline shares the measured caption rectangle and hit area.
 * https://plantuml.com/sequence-diagram */
export function drawSequenceNote(canvas: DrawingSurface, row: SequenceNoteRow, index: number, renderer: RendererName): void {
  const { y, event, bounds: { x, width, height }, lines } = row;
  const right = x + width, bottom = y + height, corner = 12;
  const color = documentPaletteStroke('yellow', renderer);
  const { fill: background } = documentFramePaint({ color: 'yellow', fill: 'solid' }, false, renderer);
  const style = { color, background, fill: 'solid' as const };
  const key = `sequence-note:${index}`;
  canvas.group('data-event="note"', () => {
    if (event.shape === 'rectangle') canvas.rectangle(x, y, width, height, key, false, style);
    else if (event.shape === 'hexagon') {
      canvas.outline([{ x: x + corner, y }, { x: right - corner, y }, { x: right, y: y + height / 2 },
        { x: right - corner, y: bottom }, { x: x + corner, y: bottom }, { x, y: y + height / 2 }], key, false, style);
    } else {
      canvas.outline([{ x, y }, { x: right - corner, y }, { x: right, y: y + corner },
        { x: right, y: bottom }, { x, y: bottom }], key, false, style);
      canvas.line([{ x: right - corner, y }, { x: right - corner, y: y + corner },
        { x: right, y: y + corner }], key + ':fold', false, { color });
    }
    canvas.withLinkSurface(background, () => lines.forEach((line, position) =>
      canvas.text(line, x + width / 2, y + 10 + position * LINE_HEIGHT)));
  }, event.link, { x, y, width, height });
}
