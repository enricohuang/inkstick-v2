import type { Style } from '../model.js';
import { measureTimingCaption, type TimingMeasuredCaption } from './timing-caption.js';
import { timingLabelBands } from './timing-label-bands.js';
import type { TextMetrics } from './text.js';

export interface TimingTickLayout {
  x: number;
  at: number;
  label: string;
  caption?: { x: number; y: number; lines: string[] };
}

interface AxisCaption extends TimingMeasuredCaption { x: number; y: number; }

export interface TimingAxisLayout {
  ticks: (AxisCaption & { index: number; at: number; label: string })[];
  titleY: number;
  bottom: number;
  rulerY?: number;
  tickEndY?: number;
  strokeWidth?: number;
  style?: Style;
  title?: TimingMeasuredCaption;
}

export function measureTimingAxis(
  ticks: TimingTickLayout[], unit: string, plotBottom: number, text: TextMetrics, style?: Style, strokeWidth?: number,
): TimingAxisLayout {
  if (strokeWidth === undefined) return { ticks: [], titleY: plotBottom, bottom: plotBottom };
  // UML 2.5.1 §17.11 separates occurrences along one linear axis. Move
  // an overlapping caption into another band without moving its tick.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  const boxes = ticks.map((tick, index) => {
    const caption = measureTimingCaption(tick.label, 190, text, style?.text);
    const width = caption.width + 10;
    return { ...caption, index, at: tick.at, label: tick.label, x: Math.max(12, tick.x - width / 2), y: 0, width };
  });
  const bands = timingLabelBands(boxes, 4);
  const rulerY = plotBottom + 8 + strokeWidth / 2;
  const tickEndY = rulerY + 6;
  const captionsTop = tickEndY + strokeWidth / 2 + 8;
  for (const [index, box] of boxes.entries()) {
    box.y = captionsTop + bands.offsets[index]!;
    ticks[index]!.caption = { x: box.x + box.width / 2, y: box.y, lines: box.lines };
  }
  const title = measureTimingCaption(`time (${unit})`, 260, text, style?.text, 15);
  const titleY = Math.max(plotBottom + 40, captionsTop + bands.height + 6);
  return { ticks: boxes, titleY, bottom: titleY + title.height + 24, rulerY, tickEndY, strokeWidth, style, title };
}
