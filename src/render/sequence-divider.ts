import type { SequenceEvent } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import {
  captionRowsHeight, LINE_HEIGHT, measureCaptionRows, type CaptionRow, type TextMetrics,
} from './text.js';

type Divider = Extract<SequenceEvent, { type: 'divider' }>;
export interface SequenceDividerRow {
  event: Divider;
  y: number;
  lines: string[];
  captions: CaptionRow[];
  bounds: { x: number; width: number; height: number };
  index?: number;
  page?: number;
}

// Excalidraw's rail uses Open Color 1.9.1 gray 600. See the pinned
// palette and complete license in third_party/open-color.
const railColor = { inkstick: '#768295', excalidraw: '#868e96' } as const;

/** PlantUML Sequence, “Divider or separator”. The rails span the
 * measured body, and only the badge wraps around the caption.
 * https://plantuml.com/sequence-diagram */
export function measureSequenceDivider(
  event: Divider, y: number, width: number, text: TextMetrics, label = event.label,
): SequenceDividerRow {
  const captions = measureCaptionRows(label, width - 140, text, 15);
  const measured = Math.max(0, ...captions.map(row => row.width ?? text.measure(row.text, 15))) + 12;
  return {
    event, y, captions, lines: captions.map(row => row.text),
    bounds: { x: (width - measured) / 2, width: measured, height: captionRowsHeight(captions) },
  };
}

export function drawSequenceDivider(
  canvas: DrawingSurface, row: SequenceDividerRow, width: number, index: number, renderer: RendererName,
): void {
  const { y, bounds, captions } = row;
  const key = 'sequence-divider-' + index;
  canvas.group('data-event="divider"', () => {
    const rail = { color: railColor[renderer] };
    for (const offset of [10, 14]) {
      canvas.line([{ x: 48, y: y + offset }, { x: width - 48, y: y + offset }], key + ':' + offset, false, rail);
    }
    if (bounds.height > 0) canvas.roundedRectangle(bounds.x, y - 3, bounds.width, bounds.height, 4, key + ':badge', {
      color: 'gray', fill: 'solid', width: 0,
    });
    let top = y;
    for (const caption of captions) {
      canvas.text(caption.text, width / 2, top, 15, 'center', { structured: caption.structured });
      top += caption.height ?? LINE_HEIGHT;
    }
  });
}
