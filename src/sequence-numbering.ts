import type { Diagnostic } from './diagnostics.js';
import type { Message, SequenceDiagram, SequenceEvent } from './model.js';

interface MessageNumber {
  value: number | string;
  label: string;
}

const safeInteger = BigInt(Number.MAX_SAFE_INTEGER);

/** PlantUML Sequence, “Message sequence numbering”. The counter follows
 * the authored event order, including all operands and logical pages.
 * Guards and participant lifetimes do not advance or reset the counter.
 * https://plantuml.com/sequence-diagram */
export function resolveSequenceNumbering(diagram: SequenceDiagram) {
  const numbers = new Map<Message, MessageNumber>();
  const diagnostics: Diagnostic[] = [];
  let next = 1n;
  let step = 1n;
  let started = diagram.numbering;
  let visible = started;

  const visit = (events: readonly SequenceEvent[], parent: string, depth: number): void => {
    if (depth > 20) return;
    for (const [index, event] of events.entries()) {
      const path = `${parent}.${index}`;
      if (event.type === 'fragment') {
        for (const [branch, operand] of event.operands.entries()) {
          visit(operand.events, `${path}.operands.${branch}.events`, depth + 1);
        }
      } else if (event.type === 'numbering') {
        if (event.action === 'start') {
          next = BigInt(event.start ?? 1);
          step = BigInt(event.increment ?? 1);
          started = visible = true;
        } else if (event.action === 'stop') {
          visible = false;
        } else if (!started) {
          diagnostics.push({
            severity: 'error', code: 'numbering-context', path,
            message: 'Numbering must start before it can resume or increment.',
            hint: 'Use a numbering start event or autonumber before this control.',
          });
        } else {
          visible = true;
          if (event.increment !== undefined) step = BigInt(event.increment);
        }
      } else if (event.type === 'message' && visible) {
        // Input fields are safe integers, but additions can exceed that
        // range. Keep those labels and public layout numbers exact.
        const label = next.toString();
        numbers.set(event, { value: next <= safeInteger ? Number(next) : label, label });
        next += step;
      }
    }
  };

  visit(diagram.events, 'events', 0);
  return { numbers, diagnostics };
}
