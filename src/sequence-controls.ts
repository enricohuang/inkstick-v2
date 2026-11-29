import type { Diagnostic } from './diagnostics.js';
import type { Message, SequenceDiagram, SequenceDuration, SequenceEvent } from './model.js';

interface EventLocation {
  event: SequenceEvent;
  path: string;
  scope: string;
  rank: number;
}

function* locatedEvents(
  events: readonly SequenceEvent[], scope: string, depth = 0, rank = { value: 0 },
): Generator<EventLocation> {
  if (depth > 20) return;
  for (const [index, event] of events.entries()) {
    const path = scope + '.' + index;
    yield { event, scope, path, rank: rank.value++ };
    if (event.type === 'group') yield* locatedEvents(event.events, path + '.events', depth + 1, rank);
    else if (event.type === 'fragment') {
      for (const [operand, branch] of event.operands.entries())
        yield* locatedEvents(branch.events, path + '.operands.' + operand + '.events', depth + 1, rank);
    }
  }
}

export interface SequenceAnchorIndex {
  anchors: Map<string, { message: Message; path: string }>;
  durations: { event: SequenceDuration; path: string }[];
  diagnostics: Diagnostic[];
}

/** PlantUML Sequence, “Anchors and Duration”. Index the first authored
 * name so an annotation can refer forward or across frame boundaries.
 * https://plantuml.com/sequence-diagram */
function indexSequenceAnchors(locations: Iterable<EventLocation>): SequenceAnchorIndex {
  const anchors: SequenceAnchorIndex['anchors'] = new Map();
  const durations: SequenceAnchorIndex['durations'] = [];
  const diagnostics: Diagnostic[] = [];
  for (const { event, path } of locations) {
    if (event.type === 'duration') durations.push({ event, path });
    if (event.type !== 'message' || event.anchor === undefined) continue;
    const earlier = anchors.get(event.anchor);
    if (earlier) diagnostics.push({ severity: 'warning', code: 'sequence-duplicate-anchor', path: path + '.anchor',
      message: `Anchor "${event.anchor}" already names ${earlier.path}; the first message wins.`,
      hint: 'Give each message a unique anchor name to select the intended sending row.',
    });
    else anchors.set(event.anchor, { message: event, path });
  }
  for (const { event, path } of durations) for (const end of ['from', 'to'] as const) {
    if (!anchors.has(event[end])) diagnostics.push({ severity: 'warning', code: 'sequence-unknown-anchor', path: path + '.' + end,
      message: `Unknown anchor "${event[end]}"; this duration annotation cannot be drawn.`,
      hint: 'Add the matching anchor to a message, or correct the duration reference. Forward references are allowed.',
    });
  }
  return { anchors, durations, diagnostics };
}

export function resolveSequenceAnchors(diagram: Pick<SequenceDiagram, 'events'>): SequenceAnchorIndex {
  return indexSequenceAnchors(locatedEvents(diagram.events, 'events'));
}

export function sequenceControlDiagnostics(diagram: SequenceDiagram): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const locations = [...locatedEvents(diagram.events, 'events')];
  const points = new Map<string, EventLocation>();
  const receiveHint = 'Use receiveAt with one unique later space.point in the same lexical scope/page;omit slant,parallel and below-caption options for this explicit receiving-row view.';
  const add = (code: string, path: string, message: string, hint: string, severity: Diagnostic['severity'] = 'error') =>
    diagnostics.push({ severity, code, path, message, hint });

  for (const row of locations) {
    const { event, path } = row;
    if (event.type === 'space' && event.point !== undefined) {
      if (points.has(event.point)) add('sequence-point-duplicate', path + '.point', 'The named receiving row is repeated.', receiveHint);
      else points.set(event.point, row);
    }
  }
  diagnostics.push(...indexSequenceAnchors(locations).diagnostics);

  for (const { event, path, scope, rank } of locations) {
    if (event.type !== 'message' || event.receiveAt === undefined) continue;
    const point = points.get(event.receiveAt);
    const at = path + '.receiveAt';
    if (!point) add('sequence-receive-point-missing', at, 'No spacing row declares the requested receiving point.', receiveHint);
    else if (point.scope !== scope)
      add('sequence-receive-point-scope', at, 'A receiving row cannot cross a group or operand scope.', receiveHint);
    else if (point.rank <= rank)
      add('sequence-receive-point-order', at, 'The receiving point must follow its sending message.', receiveHint);
    if (event.slant !== undefined || event.labelPosition === 'below')
      add('sequence-receive-point-options', at, 'This explicit receiving row cannot combine with slant,parallel or below-caption placement.', receiveHint);
  }

  type KeyedControl = EventLocation & { event: Extract<SequenceEvent, { type: 'activate' | 'deactivate' }> };
  const controls = locations.filter((row): row is KeyedControl =>
    row.event.type === 'activate' || row.event.type === 'deactivate');
  const keyedParticipants = new Set(controls.filter(row => row.event.execution !== undefined)
    .map(row => row.event.participant));
  const starts = new Map<string, KeyedControl[]>();
  const finishes = new Map<string, KeyedControl[]>();
  const keyError = (path: string, message: string) => add('sequence-execution-key', path, message,
    'Use one unique execution key for its activate/deactivate pair on the same participant. Keyed and unkeyed spans cannot mix on that participant;cross-scope pairs require executionOrder:display.');

  // UML 2.5.1 §§17.2.4.4 and 17.12.8 give an Execution its own start and
  // finish. The view key can address overlapping spans without stack order.
  for (const row of controls) {
    const { event, path } = row;
    if (event.execution === undefined) {
      if (keyedParticipants.has(event.participant))
        keyError(path, 'A participant with keyed execution spans requires keys on all activation controls.');
      continue;
    }
    const index = event.type === 'activate' ? starts : finishes;
    const matches = index.get(event.execution);
    if (matches) matches.push(row);
    else index.set(event.execution, [row]);
  }
  for (const key of new Set([...starts.keys(), ...finishes.keys()])) {
    const start = starts.get(key) ?? [];
    const finish = finishes.get(key) ?? [];
    if (start.length !== 1 || finish.length !== 1) {
      keyError((start[0] ?? finish[0])!.path + '.execution', 'Each execution key requires exactly one start and one finish.');
      continue;
    }
    const [entry] = start as [KeyedControl];
    const [exit] = finish as [KeyedControl];
    if (entry.event.participant !== exit.event.participant || entry.rank >= exit.rank ||
        (diagram.executionOrder !== 'display' && entry.scope !== exit.scope)) {
      keyError(exit.path + '.execution', 'The keyed execution finish conflicts with its actual start.');
    }
  }
  return diagnostics;
}
