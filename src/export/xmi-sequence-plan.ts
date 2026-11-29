import type { Message, SequenceDiagram, SequenceEvent } from '../model.js';
import { fragmentLifetimeMode } from '../sequence-lifetimes.js';
import { messageLifecycle } from '../sequence-messages.js';
import { xmiIdentity } from './xmi-types.js';

export interface SequenceXmiEvent {
  event: SequenceEvent;
  path: string;
  scope: string;
  viewOnly: boolean;
}
interface Execution {
  id: string;
  start: SequenceXmiEvent;
  finish?: SequenceXmiEvent;
  ambiguous: boolean;
  viewOnly: boolean;
}

/** UML 2.4.1, Superstructure §§14.3.2, 14.3.3 and 14.3.7.
 * Pair explicit control occurrences in their Interaction/operand scope.
 * Operand branches inherit execution stacks and may expose ambiguous ends.
 * Source-tree addresses remain independent of displayed rows and clocks. */
export function planSequenceXmi(model: SequenceDiagram) {
  const events: SequenceXmiEvent[] = [];
  const executions: Execution[] = [];
  const finish = (entry: Execution, ref: SequenceXmiEvent) => {
    entry.viewOnly ||= ref.viewOnly;
    if (entry.start.scope !== ref.scope || entry.finish) entry.ambiguous = true;
    else entry.finish = ref;
  };
  type Stacks = Map<string, Execution[]>;
  const copy = (stacks: Stacks): Stacks => new Map([...stacks].map(([id, stack]) => [id, [...stack]]));
  const walk = (body: SequenceEvent[], path: string, scope: string, stacks: Stacks, viewOnly: boolean) => {
    for (const [index, event] of body.entries()) {
      const ref: SequenceXmiEvent = { event, path: path + '.' + index, scope, viewOnly };
      events.push(ref);
      if (event.type === 'group') walk(event.events, ref.path + '.events', scope, stacks, viewOnly);
      else if (event.type === 'fragment') {
        const ordered = model.executionOrder === 'display' || fragmentLifetimeMode(event.operator) === 'ordered';
        for (const [index, operand] of event.operands.entries()) {
          const scope = ref.path + '.operands.' + index;
          walk(operand.events, scope + '.events', scope, ordered ? stacks : copy(stacks), viewOnly || event.viewOnly === true);
        }
      } else if (event.type === 'activate') {
        const entry = { id: xmiIdentity('execution', ref.path), start: ref, ambiguous: false, viewOnly };
        executions.push(entry);
        const stack = stacks.get(event.participant) ?? [];
        stack.push(entry);
        stacks.set(event.participant, stack);
      } else if (event.type === 'deactivate') {
        const stack = stacks.get(event.participant) ?? [];
        const index = event.execution === undefined ? stack.length - 1 : stack.findIndex(entry =>
          entry.start.event.type === 'activate' && entry.start.event.execution === event.execution);
        if (index >= 0) finish(stack.splice(index, 1)[0]!, ref);
      } else if (event.type === 'destroy' || (event.type === 'message' && messageLifecycle(event) === 'destroy')) {
        const participant = event.type === 'destroy' ? event.participant : event.to;
        if (typeof participant === 'string') {
          for (const entry of stacks.get(participant) ?? []) finish(entry, ref);
          stacks.delete(participant);
        }
      }
    }
  };
  walk(model.events, 'events', 'interaction', new Map(), false);
  const messages = events.filter((ref): ref is SequenceXmiEvent & { event: Message } => ref.event.type === 'message');
  return { events, messages, executions };
}
