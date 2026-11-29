import type { SequenceDiagram, SequenceEvent, SequenceOperand } from './model.js';
import type { Diagnostic } from './diagnostics.js';
import { messageLifecycle } from './sequence-messages.js';

/**
 * Carry the possible states of a displayed Lifeline across the finite
 * operand forms of UML 2.5.1 §§17.6.3.7–17.6.3.17. Guards stay passive.
 */
export const lifetime = { unborn: 1, live: 2, dead: 4 } as const;
export type LifetimeState = ReadonlyMap<string, number>;
type Fragment = Extract<SequenceEvent, { type: 'fragment' }>;
export function fragmentLifetimeMode(operator: Fragment['operator']) {
  if (operator === 'alt') return 'choice';
  if (operator === 'opt' || operator === 'loop') return 'optional';
  if (operator === 'par') return 'parallel';
  if (operator === 'neg') return 'negative';
  if (operator === 'break') return 'break';
  return 'ordered';
}
export interface SequenceLifetimes {
  initial: LifetimeState;
  final: LifetimeState;
  before: Map<SequenceEvent | SequenceOperand, LifetimeState>;
  after: Map<SequenceEvent | SequenceOperand, LifetimeState>;
  /** Only these axes need branch-specific visible ranges and repeated headers. */
  branched: Set<string>;
  diagnostics: Diagnostic[];
}
function lifecycleTarget(event: SequenceEvent): string | undefined {
  return event.type === 'destroy' ? event.participant
    : event.type === 'message' && messageLifecycle(event) && typeof event.to === 'string' ? event.to : undefined;
}
function effects(events: SequenceEvent[], depth = 0): Map<string, number> {
  const result = new Map<string, number>();
  if (depth > 20) return result;
  for (const event of events) {
    const id = lifecycleTarget(event);
    if (id) result.set(id, (result.get(id) ?? 0) | (event.type === 'message' && messageLifecycle(event) === 'create' ? lifetime.live : lifetime.dead));
    const bodies = event.type === 'group' ? [event.events]
      : event.type === 'fragment' && event.operator !== 'neg' ? event.operands.map(o => o.events) : [];
    for (const body of bodies) for (const [id, mask] of effects(body, depth + 1)) result.set(id, (result.get(id) ?? 0) | mask);
  }
  return result;
}
const union = (states: LifetimeState[]): Map<string, number> => {
  const merged = new Map<string, number>();
  for (const state of states) for (const [id, mask] of state) merged.set(id, (merged.get(id) ?? 0) | mask);
  return merged;
};
export function resolveSequenceLifetimes(diagram: SequenceDiagram): SequenceLifetimes {
  const display = diagram.lifetimePolicy === 'display';
  const creations = new Set<string>(), branched = new Set<string>();
  const gather = (events: SequenceEvent[], conditional = false, depth = 0) => {
    if (depth > 20) return;
    for (const event of events) {
      const id = lifecycleTarget(event);
      if (id && event.type === 'message' && messageLifecycle(event) === 'create') creations.add(id);
      if (id && (conditional||display)) branched.add(id);
      if (event.type === 'group') gather(event.events, conditional, depth + 1);
      else if (event.type === 'fragment') for (const operand of event.operands) gather(operand.events, true, depth + 1);
    }
  };
  gather(diagram.events);
  const initial = new Map(diagram.participants.map(p => [p.id, creations.has(p.id) ? lifetime.unborn : lifetime.live]));
  const before = new Map<SequenceEvent | SequenceOperand, LifetimeState>();
  const after = new Map<SequenceEvent | SequenceOperand, LifetimeState>();
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint: string, severity: Diagnostic['severity'] = 'error') => diagnostics.push({ code, path, message, hint, severity });
  const alive = (state: LifetimeState, id: string, path: string) => {
    const mask = state.get(id);
    if (mask === undefined || mask === lifetime.live) return;
    if (mask & lifetime.live) add('conditional-lifeline', path, `Lifeline "${id}" is live on only some preceding paths.`, 'Make the lifetime change common to every alternative, or keep this occurrence inside the branch where the participant is live.', 'warning');
    else if (mask & lifetime.dead) add('destroyed-lifeline', path, `Lifeline "${id}" has already been destroyed.`, 'Move this occurrence before destruction, or use a distinct participant ID for a different instance.');
    else add('uncreated-lifeline', path, `Lifeline "${id}" is used before its create message.`, 'Move its create message before this occurrence, or keep the occurrence in an alternative that creates it.');
  };
  const walk = (events: SequenceEvent[], incoming: LifetimeState, path: string, depth = 0): Map<string, number> => {
    let state = new Map(incoming);
    if (depth > 20) return state;
    events.forEach((event, i) => {
      const p = `${path}.${i}`;
      if (event.type === 'fragment') before.set(event, new Map(state));
      if (event.type === 'message') {
        const change = messageLifecycle(event), target = event.to;
        if (typeof event.from === 'string') alive(state, event.from, `${p}.from`);
        if (typeof target === 'string') {
          if (change !== 'create') alive(state, target, `${p}.to`);
          if (change === 'create' && state.has(target)) {
            const mask = state.get(target)!, location = event.lifecycle ? `${p}.lifecycle` : p;
            if (!(mask & lifetime.unborn)) {add(mask & lifetime.dead ? 'destroyed-lifeline' : 'duplicate-create', location,
              mask & lifetime.dead ? `A destroyed lifeline "${target}" cannot be recreated.` : `Lifeline "${target}" is created more than once.`, 'Use separate IDs for separate instances; alternatives can each create the same previously unborn lifeline.');
              if (display) state.set(target, lifetime.live);
            }
            else {
              if (mask !== lifetime.unborn) add('conditional-create', location, `Lifeline "${target}" already exists or is destroyed on some preceding paths.`, 'Keep this create message inside a path where the lifeline is unborn, or use a distinct participant ID.', 'warning');
              state.set(target, lifetime.live);
            }
          } else if (change === 'destroy' && state.has(target)) state.set(target, lifetime.dead | (state.get(target)! & lifetime.unborn));
        }
      } else if (event.type === 'destroy') {
        alive(state, event.participant, `${p}.participant`);
        if (state.has(event.participant)) state.set(event.participant, lifetime.dead | (state.get(event.participant)! & lifetime.unborn));
      } else if (event.type === 'activate' || event.type === 'deactivate') {
        alive(state, event.participant, `${p}.participant`);
      } else if (event.type === 'group') {
        // PlantUML Sequence, “Grouping message”. A presentation group
        // has a single ordered body, so its lifetimes continue outward.
        // https://plantuml.com/sequence-diagram
        state = walk(event.events, state, `${p}.events`, depth + 1);
      } else if (event.type === 'fragment') {
        const mode = display ? 'ordered' : event.viewOnly ? 'view' : fragmentLifetimeMode(event.operator);
        const entry = new Map(state);
        const outputs: LifetimeState[] = [];
        const writes = event.operands.map(operand => effects(operand.events));
        const displayed = !display && event.viewOnly ? new Map(entry) : undefined;
        event.operands.forEach((operand, j) => {
          // A visual region is not a UML operand. Preserve the entry and any
          // preceding displayed outcomes instead of inventing branch traces.
          const input = new Map(mode === 'view' ? displayed! : mode === 'ordered' ? state : entry);
          if (mode === 'parallel') for (const [id, mask] of input) {
            const other = writes.reduce((bits, effects, k) => bits | (k === j ? 0 : effects.get(id) ?? 0), 0);
            // Interleaving can place another operand's lifetime event before a
            // read. Preserve both possibilities rather than imposing row order.
            if (other) input.set(id, mask | other);
          }
          before.set(operand, new Map(input));
          const output = walk(operand.events, input, `${p}.operands.${j}.events`, depth + 1);
          after.set(operand, new Map(output));
          outputs.push(output);
          if (displayed) for (const [id, mask] of output) displayed.set(id, (displayed.get(id) ?? 0) | mask);
          if (mode === 'ordered') state = output;
        });
        if (mode === 'view') state = displayed!;
        else if (mode === 'choice') {
          const exhaustive = event.operands.some(o => !o.guard?.trim() || o.guard.trim().toLowerCase() === 'else');
          state = union(exhaustive ? outputs : [entry, ...outputs]);
        } else if (mode === 'optional') {
          state = union([entry, ...outputs]);
          if (event.operator === 'loop' && writes.some(effects => effects.size)) add('loop-lifecycle', p,
            'This loop displays one iteration of its lifetime changes; repeated instance identity is not evaluated.', 'Check the authored iteration bounds and use distinct participant identities when different instances must be distinguished.', 'warning');
        } else if (mode === 'negative' || mode === 'break') state = entry;
        else if (mode === 'parallel') {
          state = new Map(entry);
          for (const [id, mask] of entry) {
            const writers = writes.flatMap((effects, k) => effects.has(id) ? [k] : []);
            if (!writers.length) continue;
            // End states belong to operands that actually change this axis.
            // Pure readers cannot revive it at the parallel merge.
            state.set(id, writers.reduce((bits, k) => bits | (outputs[k]!.get(id) ?? mask), 0));
            if (writers.length > 1) add('parallel-lifecycle', p, `Multiple parallel operands change the lifetime of "${id}".`, 'Order the lifetime changes with seq/strict, or use distinct participant IDs; interleaving safety is not proven.', 'warning');
          }
        }
      }
      if (event.type === 'fragment') after.set(event, new Map(state));
    });
    return state;
  };
  const final = walk(diagram.events, initial, 'events');
  // Preserve strict semantic findings as located advice while drawing the
  // explicit view. A displayed row order never proves a UML interaction trace.
  const findings = display
    ? resolveSequenceLifetimes({ ...diagram, lifetimePolicy: undefined }).diagnostics.map(d => ({ ...d, severity: 'warning' as const }))
    : diagnostics;
  return { initial, final, before, after, branched, diagnostics:findings };
}
