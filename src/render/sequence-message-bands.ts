import type { Message, SequenceEvent } from '../model.js';
import type { Point } from './canvas.js';

export interface MessageBandMetrics {
  message: Message;
  shaft: readonly Point[];
  left: number;
  right: number;
  captionHeight: number;
  topClearance: number;
  arrival: number;
}

export interface ParallelMessagePlacement {
  band: { above: number; below: number };
  captionOffset: number;
}
interface CaptionInterval { left: number; right: number; occupied: number }
const overlap = (start: number, end: number, otherStart: number, otherEnd: number) =>
  Math.min(Math.max(start, end), Math.max(otherStart, otherEnd)) - Math.max(Math.min(start, end), Math.min(otherStart, otherEnd));

/** Only a shared segment obstructs parallel shafts. A common end or an
 * ordinary crossing still lets a reader follow both directed routes.
 * UML 2.5.1 §§17.4.3.2–17.4.3.4 keep those ends independent of view rows.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
function coincident(a: readonly Point[], b: readonly Point[]): boolean {
  return a.slice(1).some((end, index) => {
    const start = a[index]!;
    const dx = end.x - start.x, dy = end.y - start.y;
    if (!dx && !dy) return false;
    const collinear = (point: Point) => Math.abs(dx * (point.y - start.y) - dy * (point.x - start.x)) < 0.0001;
    return b.slice(1).some((otherEnd, otherIndex) => {
      const otherStart = b[otherIndex]!;
      return collinear(otherStart) && collinear(otherEnd) &&
        (Math.abs(dx) >= Math.abs(dy)
          ? overlap(start.x, end.x, otherStart.x, otherEnd.x)
          : overlap(start.y, end.y, otherStart.y, otherEnd.y)) > 0.0001;
    });
  });
}

function measureBand(items: readonly MessageBandMetrics[], lineHeight: number, placements: Map<Message, ParallelMessagePlacement>) {
  const top: CaptionInterval[] = [], bottom: CaptionInterval[] = [];
  const band = { above: 0, below: 72 };
  for (const item of items) {
    const below = item.message.labelPosition === 'below';
    const occupied = below ? bottom : top;
    let clearance = below ? item.arrival + 5 : 5;
    for (const previous of occupied) if (item.right > previous.left && item.left < previous.right)
      clearance = Math.max(clearance, previous.occupied + 8);
    const captionEnd = clearance + item.captionHeight;
    occupied.push({ left: item.left, right: item.right, occupied: captionEnd });
    band.above = Math.max(band.above, item.topClearance, below ? 0 : captionEnd - lineHeight - 5);
    band.below = Math.max(band.below, item.arrival + 72, below ? captionEnd + lineHeight + 12 : 0);
    placements.set(item.message, { band, captionOffset: below ? clearance : -captionEnd });
  }
}

/** PlantUML Sequence, “Parallel messages (with teoz)”. Invisible
 * directives leave a local anchor available until another visible row
 * or scope boundary. The model order still drives lifecycle effects.
 * https://plantuml.com/sequence-diagram */
export function scopeParallelMessagePlacements(
  events: readonly SequenceEvent[], metrics: (message: Message) => MessageBandMetrics,
  lineHeight: number, onOverlap: (index: number) => void,
): Map<Message, ParallelMessagePlacement> {
  const placements = new Map<Message, ParallelMessagePlacement>();
  if (!events.some(event => event.type === 'message' && event.parallel)) return placements;
  let run: { event: Message; index: number }[] = [];
  const finishRun = () => {
    if (run.length > 1) {
      let band: MessageBandMetrics[] = [];
      for (const { event, index } of run) {
        const item = metrics(event);
        if (band.some(previous => coincident(item.shaft, previous.shaft))) {
          measureBand(band, lineHeight, placements);
          onOverlap(index);
          band = [];
        }
        band.push(item);
      }
      measureBand(band, lineHeight, placements);
    }
    run = [];
  };
  for (const [index, event] of events.entries()) {
    if (event.type === 'message') {
      if (!event.parallel) finishRun();
      run.push({ event, index });
    } else if (!['numbering', 'activate', 'deactivate', 'destroy', 'space', 'duration'].includes(event.type)) finishRun();
  }
  finishRun();
  return placements;
}
