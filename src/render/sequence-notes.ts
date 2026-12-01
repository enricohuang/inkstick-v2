import type { SequenceNote } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import { shadowDistance, shadowFilled } from './compact-shadow.js';
import { documentFramePaint, documentPaletteStroke } from './document-frame.js';
import { measureSequenceCaption } from './sequence-caption.js';
import { drawStyledCaption, styledCaptionExtent, type StyledCaptionRow } from './styled-caption.js';
import { FONT_SIZE, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

export interface SequenceNoteRow {
  event: SequenceNote;
  y: number;
  noteAnchorX?: number;
  noteAnchorY?: number;
  bounds: { x: number; width: number; height: number };
  lines: string[];
  captions?: StyledCaptionRow[];
  index?: number;
  page?: number;
}

const noteTextInset = 36;

export function sequenceSideNoteWidth(event: SequenceNote, label: string, text: TextMetrics): number {
  if (event.style?.text && !text.terminal) {
    const rows = measureSequenceCaption(label, 230, text, FONT_SIZE, event.style.text);
    return Math.max(100, styledCaptionExtent(rows).width + noteTextInset);
  }
  return Math.max(100, ...wrapMeasured(label, 230, text).map(line => text.measure(line) + noteTextInset));
}

/** PlantUML Sequence, "Some other notes" and "Note over all
 * participants [across]". The covered header extents give the note
 * one body width, including when the list is authored right to left.
 * https://plantuml.com/sequence-diagram */
export function measureSequenceNote(
  event: SequenceNote, x: number, width: number, y: number, text: TextMetrics, displayLabel = event.label,
): SequenceNoteRow {
  // Use the measured caption rows again at paint time, including after
  // a logical page moves the note's box. Both backends use their own
  // selected font for wrapping, dimensions and visible text.
  if (event.style?.text && !text.terminal) {
    const captions = measureSequenceCaption(displayLabel, Math.max(1, width - noteTextInset), text, FONT_SIZE, event.style.text);
    return { event, y, bounds: { x, width, height: styledCaptionExtent(captions).height + 24 },
      lines: captions.map(row => row.text), captions };
  }
  const lines = wrapMeasured(displayLabel, width - noteTextInset, text);
  return { event, y, bounds: { x, width, height: lines.length * LINE_HEIGHT + 24 }, lines };
}

/** PlantUML Sequence, "Changing notes shape [hnote, rnote]". Every
 * outline shares the measured caption rectangle and hit area.
 * https://plantuml.com/sequence-diagram */
export function drawSequenceNote(canvas: DrawingSurface, row: SequenceNoteRow, index: number, renderer: RendererName): void {
  const { y, event, bounds: { x, width, height }, lines, captions } = row;
  const right = x + width, bottom = y + height, corner = 12;
  const { fill } = documentFramePaint({ color: event.style?.color ?? 'yellow', fill: 'solid' }, false, renderer);
  const color = documentPaletteStroke(event.style?.color ?? 'yellow', renderer);
  const style = { fill: 'solid' as const, background: fill, ...event.style, color };
  const background = style.fill === 'none' ? undefined : style.background;
  const key = `sequence-note:${index}`;
  const shape = event.shape ?? 'folded';
  const points = shape === 'hexagon'
    ? [{ x: x + corner, y }, { x: right - corner, y }, { x: right, y: y + height / 2 },
      { x: right - corner, y: bottom }, { x: x + corner, y: bottom }, { x, y: y + height / 2 }]
    : [{ x, y }, { x: right - corner, y }, { x: right, y: y + corner }, { x: right, y: bottom }, { x, y: bottom }];
  const { noteAnchorX, noteAnchorY } = row;
  if (noteAnchorX !== undefined && noteAnchorY !== undefined) {
    const landing = Math.max(x + 12, Math.min(right - 12, noteAnchorX));
    canvas.group(`data-note-leader="${index}" data-note-anchor-x="${noteAnchorX}" data-note-anchor-y="${noteAnchorY}"`, () =>
      canvas.line([{ x: noteAnchorX, y: noteAnchorY }, { x: landing, y }], key + ':leader', false,
        { color, dash: [2, 4], roughness: 0 }));
  }
  canvas.group('data-event="note"', () => {
    const box = { x, y, width, height };
    const distance = shadowDistance(style, box);
    const silhouette = shadowFilled(style);
    if (distance && (silhouette || style.width !== 0)) canvas.symbolShadow({
      box, distance, fill: silhouette, strokeWidth: style.width, radius: 0,
      ...(shape !== 'rectangle' && { outline: 'M ' + points.map(point => point.x + ' ' + point.y).join(' L ') + ' Z' }),
    });
    if (shape === 'rectangle') canvas.rectangle(x, y, width, height, key, false, style);
    else canvas.outline(points, key, false, style);
    if (shape === 'folded' && style.width !== 0) {
      const { strokeGradient, width, roughness, dash, line } = style;
      canvas.line([{ x: right - corner, y }, { x: right - corner, y: y + corner },
        { x: right, y: y + corner }], key + ':fold', false, { color, strokeGradient, width, roughness, dash, line });
    }
    canvas.withLinkSurface(background, () => {
      if (!captions) return lines.forEach((line, position) => canvas.text(line, x + width / 2, y + 10 + position * LINE_HEIGHT));
      let top = y + 10;
      for (const caption of captions) {
        drawStyledCaption(canvas, caption, x + noteTextInset / 2, right - noteTextInset / 2, top, 'center', background);
        top += caption.height ?? LINE_HEIGHT;
      }
    });
  }, event.link, { x, y, width, height });
}
