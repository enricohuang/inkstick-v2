import type { Message, SequenceEvent, SequenceNote } from '../model.js';
import type { Point } from './canvas.js';

export interface MessageBandMetrics {
  message: Message;
  shaft: readonly Point[];
  left: number;
  right: number;
  captionHeight: number;
  topClearance: number;
  arrival: number;
  created?: BandBounds;
}

export interface NoteBandMetrics {
  note: SequenceNote;
  left: number;
  right: number;
  height: number;
  anchorX: number;
}
type BandEvent = Message | SequenceNote;
type Metrics = MessageBandMetrics | NoteBandMetrics;
interface BandBounds { left: number; right: number; top: number; bottom: number }
interface Band { above: number; below: number }
type Placement =
  | { kind: 'message'; band: Band; captionOffset: number }
  | { kind: 'note'; band: Band; bodyOffset: number; anchorX?: number };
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

const intersects = (a: BandBounds, b: BandBounds) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Check the full segment, including a slanted or self-message leg.
 * This is rectangle clipping in the local coordinate with send Y = 0. */
function clipsShaft(box: BandBounds, shaft: readonly Point[]): boolean {
  return shaft.slice(1).some((end, index) => {
    const start = shaft[index]!;
    let enter = 0, leave = 1;
    for (const [from, to, low, high] of [[start.x, end.x, box.left, box.right], [start.y, end.y, box.top, box.bottom]] as const) {
      if (from === to) {
        if (from < low || from > high) return false;
        continue;
      }
      const a = (low - from) / (to - from), b = (high - from) / (to - from);
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
    return enter <= leave;
  });
}

function measureBand(items: readonly Metrics[], lineHeight: number, placements: Map<BandEvent, Placement>) {
  const top: CaptionInterval[] = [], bottom: CaptionInterval[] = [];
  const band: Band = { above: 0, below: 72 };
  const messages = items.filter((item): item is MessageBandMetrics => 'message' in item);
  const notes: BandBounds[] = [];
  for (const item of items) {
    if (!('note' in item)) continue;
    const aligned = item.note.aligned ? notes.at(-1) : undefined;
    const origin = aligned?.top ?? -item.height / 2;
    const box = { left: item.left, right: item.right, top: origin, bottom: origin + item.height };
    // An annotation can share the row while leaving each MessageEnd and
    // the created participant head visible. Its leader retains the
    // local anchor after the rectangle moves below the obstructing paint.
    if (messages.some(message => clipsShaft(box, message.shaft) || message.created && intersects(box, message.created))) {
      box.top = Math.max(...messages.map(message => Math.max(message.arrival, message.created?.bottom ?? 0))) + 14;
      box.bottom = box.top + item.height;
    }
    for (const previous of notes) if (previous !== aligned && intersects(box, previous)) {
      box.top = previous.bottom + 14;
      box.bottom = box.top + item.height;
    }
    notes.push(box);
    band.above = Math.max(band.above, -box.top);
    band.below = Math.max(band.below, box.bottom + 50);
    placements.set(item.note, { kind: 'note', band, bodyOffset: box.top,
      ...(box.top !== origin && { anchorX: item.anchorX }) });
  }
  for (const item of messages) {
    const below = item.message.labelPosition === 'below';
    const occupied = below ? bottom : top;
    let clearance = below ? item.arrival + 5 : 5;
    for (const note of notes) if (item.right > note.left && item.left < note.right) {
      const near = below ? note.top : -note.bottom;
      const far = below ? note.bottom : -note.top;
      if (far > clearance && near < clearance + item.captionHeight) clearance = far + 8;
    }
    for (const previous of occupied) if (item.right > previous.left && item.left < previous.right)
      clearance = Math.max(clearance, previous.occupied + 8);
    const captionEnd = clearance + item.captionHeight;
    occupied.push({ left: item.left, right: item.right, occupied: captionEnd });
    band.above = Math.max(band.above, item.topClearance, below ? 0 : captionEnd - lineHeight - 5);
    band.below = Math.max(band.below, item.arrival + 72, below ? captionEnd + lineHeight + 12 : 0);
    placements.set(item.message, { kind: 'message', band, captionOffset: below ? clearance : -captionEnd });
  }
}

/** PlantUML Sequence, “Parallel messages (with teoz)”. Invisible
 * directives leave a local anchor available until another visible row
 * or scope boundary. The model order still drives lifecycle effects.
 * https://plantuml.com/sequence-diagram */
export function scopeParallelPlacements(
  events: readonly SequenceEvent[], metrics: (event: BandEvent) => Metrics,
  lineHeight: number, onOverlap: (index: number) => void,
): Map<BandEvent, Placement> {
  const placements = new Map<BandEvent, Placement>();
  if (!events.some(event => (event.type === 'message' || event.type === 'note') && event.parallel)) return placements;
  let run: { event: BandEvent; index: number }[] = [];
  const finishRun = () => {
    if (run.slice(1).some(({ event }) => event.parallel)) {
      let band: Metrics[] = [];
      for (const { event, index } of run) {
        const item = metrics(event);
        if ('message' in item && band.some(previous => 'message' in previous && coincident(item.shaft, previous.shaft))) {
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
    if (event.type === 'message' || event.type === 'note') {
      if (!event.parallel && !(event.type === 'note' && event.aligned && run.at(-1)?.event.type === 'note')) finishRun();
      run.push({ event, index });
    } else if (!['numbering', 'activate', 'deactivate', 'destroy', 'space', 'duration'].includes(event.type)) finishRun();
  }
  finishRun();
  return placements;
}
