import type { SequenceEvent, SequencePageBreak } from './model.js';

/** A page boundary follows event traversal order, including operand scopes. */
export function sequencePageBreaks(events: readonly SequenceEvent[]): SequencePageBreak[] {
  const result: SequencePageBreak[] = [];
  const walk = (events: readonly SequenceEvent[], depth: number) => {
    if (depth > 20) return;
    for (const event of events) {
      if (event.type === 'page-break') result.push(event);
      else if (event.type === 'fragment') {
        for (const operand of event.operands) walk(operand.events, depth + 1);
      }
    }
  };
  walk(events, 0);
  return result;
}
