import type { SequenceEvent, Style } from '../model.js';
import { shadowDistance } from './compact-shadow.js';
import type { SequenceFrame } from './sequence-frames.js';

export type SequenceBlock = Extract<SequenceEvent, { type: 'group' | 'fragment' }>;
export const sequenceBlock = (event: SequenceEvent): event is SequenceBlock =>
  event.type === 'group' || event.type === 'fragment';

/** PlantUML Sequence draws a group or fragment as a single visible
 * statement. A local parallel run uses that statement as its anchor.
 * UML 2.5.1 §§17.6.3–17.6.4 retain each operand's authored scope.
 * https://plantuml.com/sequence-diagram
 * https://plantuml.com/teoz
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function parallelFrameRuns(events: readonly SequenceEvent[]): Map<SequenceBlock, SequenceBlock[]> {
  const runs = new Map<SequenceBlock, SequenceBlock[]>();
  if (!events.some(event => sequenceBlock(event) && event.parallel)) return runs;
  let group: SequenceBlock[] = [];
  const record = () => {
    if (group.length > 1) for (const frame of group) runs.set(frame, group);
    group = [];
  };
  for (const event of events) {
    if (sequenceBlock(event)) {
      if (!event.parallel) record();
      group.push(event);
    } else if (event.type !== 'numbering' && event.type !== 'duration') record();
  }
  record();
  return runs;
}

/** A message or note beside a frame needs to see the frame's actual
 * participant span. Invisible numbering and duration rows retain it. */
export function framesWithParallelRows(events: readonly SequenceEvent[]): ReadonlySet<SequenceBlock> {
  const selected = new Set<SequenceBlock>();
  let previous: SequenceBlock | undefined;
  for (const event of events) {
    if (sequenceBlock(event)) previous = event;
    else if (event.type !== 'numbering' && event.type !== 'duration') {
      if (previous && (event.type === 'message' || event.type === 'note') && event.parallel) selected.add(previous);
      previous = undefined;
    }
  }
  return selected;
}

interface AxisBounds { left: number; right: number }
type ParticipatingRow = Extract<SequenceEvent, { type: 'message' | 'note' | 'reference' | 'activate' | 'deactivate' | 'destroy' }>;
export function frameContentBounds(block: SequenceBlock, bounds: (event: ParticipatingRow) => AxisBounds | undefined): AxisBounds | undefined {
  let left = Infinity, right = -Infinity;
  const visit = (events: readonly SequenceEvent[]) => {
    for (const event of events) {
      switch (event.type) {
        case 'group': visit(event.events); break;
        case 'fragment': for (const operand of event.operands) visit(operand.events); break;
        case 'message': case 'note': case 'reference': case 'activate': case 'deactivate': case 'destroy': {
          const area = bounds(event);
          if (!area) break;
          left = Math.min(left, area.left);
          right = Math.max(right, area.right);
          break;
        }
      }
    }
  };
  visit(block.type === 'group' ? block.events : block.operands.flatMap(operand => operand.events));
  return left <= right ? { left, right } : undefined;
}

/** Compare sibling paint extents, including stroke and preceding shadow.
 * A disjoint sibling may still use the original top after an
 * overlapping one has moved to a later band. */
export function siblingFrameTop(origin: number, bounds: { x: number; width: number; style?: Style }, placed: readonly SequenceFrame[]): number {
  const stroke = (bounds.style?.width ?? 2) / 2;
  const left = bounds.x - stroke, right = bounds.x + bounds.width + stroke;
  let top = origin;
  for (const frame of placed) {
    const border = (frame.style?.width ?? 2) / 2;
    const shadow = shadowDistance(frame.style, frame);
    if (left < frame.x + frame.width + border + shadow && right > frame.x - border) {
      top = Math.max(top, frame.y + frame.height + border + shadow + stroke + 24);
    }
  }
  return top;
}
