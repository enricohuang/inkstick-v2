import type { UmlModelIdentity } from './ownership.js';
import type { ExactTimingNumber } from './native-timing-literals.js';
import type { NativeTimingConstraint, NativeTimingObservation } from './native-timing.js';
import type { NativeInteractionMessage } from './native-interaction.js';
import { TimingViewContext, timingIdentityKey as key } from './timing-view-context.js';
export interface NativeTimingSampleBinding {
  readonly sampleId: string;
  readonly element: UmlModelIdentity;
  readonly event: UmlModelIdentity;
  readonly point: UmlModelIdentity;
  readonly pointMetaclass: string;
  readonly nativeOwner: UmlModelIdentity;
  readonly lifeline: UmlModelIdentity;
  readonly occurrenceId?: string;
  readonly boundary?: 'start' | 'finish';
  readonly at: ExactTimingNumber;
  readonly position: number;
  readonly label: string;
  readonly noteIndex: number;
  readonly observation?: NativeTimingObservation;
}
export interface NativeTimingSegmentBinding {
  readonly segmentId: string;
  readonly invariant: UmlModelIdentity;
  readonly lifeline: UmlModelIdentity;
  readonly fromSample: string;
  readonly toSample: string;
  readonly from: ExactTimingNumber;
  readonly to: ExactTimingNumber;
  readonly fromPosition: number;
  readonly toPosition: number;
  readonly stateToken: string;
  readonly caption: string;
}
export interface NativeTimingAnnotationBinding {
  readonly element: UmlModelIdentity;
  readonly occurrenceId?: string;
  readonly kind: 'constraint' | 'observation';
  readonly native: NativeTimingConstraint | NativeTimingObservation;
  readonly from: NativeTimingSampleBinding;
  readonly to: NativeTimingSampleBinding;
  readonly displayValue: ExactTimingNumber;
  readonly valueSource: 'view-samples';
  readonly label: string;
  readonly annotationIndex: number;
}
export interface NativeTimingMessageBinding {
  readonly element: UmlModelIdentity;
  readonly occurrenceId?: string;
  readonly native: NativeInteractionMessage;
  readonly send: NativeTimingSampleBinding;
  readonly receive: NativeTimingSampleBinding;
  readonly diagramIndex: number;
}
export interface NativeTimingInvariantOrderFact {
  readonly invariant: UmlModelIdentity;
  readonly nextOccurrence: UmlModelIdentity;
  readonly scope: UmlModelIdentity;
  readonly basis: 'ordered-native-scope';
}
/** Binds finite, authored Timing labels to actual native events and roles. */
export class TimingViewBindings {
  readonly invariantOrderFacts: NativeTimingInvariantOrderFact[] = [];
  readonly samples: NativeTimingSampleBinding[] = [];
  readonly segments: NativeTimingSegmentBinding[] = [];
  readonly constraints: NativeTimingAnnotationBinding[] = [];
  readonly observations: NativeTimingAnnotationBinding[] = [];
  readonly messages: NativeTimingMessageBinding[] = [];
  readonly bySample = new Map<string, NativeTimingSampleBinding>();
  readonly fragments: Map<
    string,
    TimingViewContext['inspection']['basis']['fragments'][number]
  >;
  readonly byObservation: Map<string, NativeTimingObservation>;
  constructor(readonly c: TimingViewContext) {
    this.fragments = new Map(c.inspection.basis.fragments.map((f) => [key(f.element), f]));
    this.byObservation = new Map(c.inspection.observations.map((o) => [key(o.element), o]));
    const assigned = new Map<string, NativeTimingSampleBinding>();
    for (const [i, row] of c.data.samples.entries()) {
      const path = '/timingView/samples/' + i;
      if (this.bySample.has(row.id))
        c.fail(path + '/id', 'native-timing-sample-duplicate', 'Sample IDs must be unique.');
      const node = c.node(row.element),
        obs = this.byObservation.get(key(row.element));
      if (obs && obs.metaclass !== 'TimeObservation')
        c.fail(
          path + '/element',
          'native-timing-sample-kind',
          'A DurationObservation needs explicit from/to bindings.',
          'unsupported-capability',
          row.element,
        );
      const event = obs ? obs.events[0]!.element : row.element;
      const sourceFragment = this.fragments.get(key(event));
      if (
        !obs &&
        row.boundary &&
        !sourceFragment?.start &&
        !c.inspection.basis.messages.some((m) => key(m.element) === key(event))
      )
        c.fail(
          path + '/boundary',
          'native-timing-sample-phase',
          'An instantaneous native point has no separate start/finish boundary.',
        );
      if (obs && row.boundary)
        c.fail(
          path + '/boundary',
          'native-timing-sample-phase',
          'A TimeObservation retains its own native firstEvent selection.',
        );
      if (
        !obs &&
        !this.fragments.has(key(event)) &&
        !c.inspection.basis.messages.some((m) => key(m.element) === key(event))
      ) {
        const known = c.native.catalog.isSubtypeOf(node.metaclass, 'InteractionFragment');
        c.fail(
          path + '/element',
          known ? 'native-timing-event-scope' : 'native-timing-sample-kind',
          known
            ? 'The native event is outside the selected Interaction.'
            : 'This native NamedElement has no implemented numeric Timing point.',
          known ? 'invalid-model' : 'inconclusive',
          row.element,
        );
      }
      const resolved = this.resolve(
          event,
          obs ? (obs.firstEvents[0] ? 'start' : 'finish') : row.boundary,
          path,
        ),
        at = c.number(row.at, path + '/at'),
        position = c.position(at, path + '/at'),
        o = c.use(row.element);
      c.use(resolved.point);
      c.life(resolved.lifeline);
      // One occurrence may be used through several aliases. Each alias
      // must leave its exact assignment consistent with the others.
      const prior = assigned.get(key(resolved.point));
      if (prior && c.compare(prior.at, at) !== 0)
        c.fail(
          path + '/at',
          'native-timing-event-assignment',
          'One actual instantaneous native point has contradictory authored time assignments.',
        );
      const inv = c.inspection.invariants.find((s) => key(s.element) === key(resolved.point)),
        m = c.inspection.basis.messages.find((m) =>
          [m.sendEvent, m.receiveEvent].some((p) => p && key(p) === key(resolved.point)),
        ),
        caption = inv
          ? inv.specification.caption
          : obs
            ? c.name(row.element)
            : m
              ? m.name
              : resolved.boundary
                ? 'Execution ' + resolved.boundary
                : c.name(event);
      const sample: NativeTimingSampleBinding = {
        sampleId: row.id,
        element: row.element,
        event,
        point: resolved.point,
        pointMetaclass: resolved.metaclass,
        nativeOwner: resolved.owner,
        lifeline: resolved.lifeline,
        ...(o ? { occurrenceId: o.id } : {}),
        ...(resolved.boundary ? { boundary: resolved.boundary } : {}),
        at,
        position,
        label: c.text(caption + ' @ ' + row.at + ' ' + c.data.unit),
        noteIndex: i,
        ...(obs ? { observation: obs } : {}),
      };
      assigned.set(key(resolved.point), sample);
      this.samples.push(sample);
      this.bySample.set(row.id, sample);
    }
    this.checkOrder(assigned);
    const seenSegments = new Set<string>();
    for (const [i, row] of (c.data.segments ?? []).entries()) {
      const path = '/timingView/segments/' + i;
      if (seenSegments.has(row.id))
        c.fail(path + '/id', 'native-timing-segment-duplicate', 'Segment IDs must be unique.');
      seenSegments.add(row.id);
      // UML 2.5.1 §17.2.4.5 gives a StateInvariant a point condition.
      // Only an explicit plateau interval carries that caption across time.
      const inv = c.inspection.invariants.find((s) => key(s.element) === key(row.invariant));
      if (!inv)
        c.fail(
          path + '/invariant',
          'native-timing-segment-invariant',
          'A plateau requires an actual StateInvariant in the selected Interaction.',
        );
      if (key(inv!.covered) !== key(row.lifeline))
        c.fail(
          path + '/lifeline',
          'native-timing-segment-coverage',
          'The segment Lifeline must be the actual StateInvariant coverage.',
        );
      c.life(row.lifeline);
      c.use(row.invariant);
      const from = this.sample(row.from, path + '/from'),
        to = this.sample(row.to, path + '/to');
      if (c.compare(from.at, to.at) >= 0)
        c.fail(
          path,
          'native-timing-segment-interval',
          'A plateau requires an explicit positive interval. Use a sample for a point invariant.',
        );
      if (from.position >= to.position)
        c.fail(
          path,
          'native-timing-plot-range',
          'This exact plateau collapses under finite plotting precision.',
          'inconclusive',
        );
      const segment: NativeTimingSegmentBinding = {
        segmentId: row.id,
        invariant: row.invariant,
        lifeline: row.lifeline,
        fromSample: row.from,
        toSample: row.to,
        from: from.at,
        to: to.at,
        fromPosition: from.position,
        toPosition: to.position,
        stateToken: c.id('state:' + key(row.invariant)),
        caption: inv!.specification.caption,
      };
      this.segments.push(segment);
    }
    const ordered = [...this.segments].sort((a, b) => {
      c.spend();
      return key(a.lifeline) < key(b.lifeline)
        ? -1
        : key(a.lifeline) > key(b.lifeline)
          ? 1
          : c.compare(a.from, b.from);
    });
    for (let i = 1; i < ordered.length; i++) {
      const a = ordered[i - 1]!,
        b = ordered[i]!;
      if (
        key(a.lifeline) === key(b.lifeline) &&
        c.compare(a.to, b.from) < 0 &&
        a.toPosition === b.fromPosition
      )
        c.fail(
          '/timingView/segments',
          'native-timing-plot-range',
          'A positive authored gap collapses under finite plotting precision.',
          'inconclusive',
        );
      if (key(a.lifeline) === key(b.lifeline) && c.compare(a.to, b.from) > 0)
        c.fail(
          '/timingView/segments',
          'native-timing-segment-overlap',
          'Explicit state plateaus on one Lifeline must not overlap.',
        );
    }
    const seen = new Set<string>();
    for (const [kind, rows] of [
      ['constraint', c.data.constraints ?? []],
      ['observation', c.data.observations ?? []],
    ] as const)
      for (const [i, row] of rows.entries()) {
        const path =
          '/timingView/' + (kind === 'constraint' ? 'constraints' : 'observations') + '/' + i;
        if (seen.has(key(row.element)))
          c.fail(
            path + '/element',
            'native-timing-annotation-duplicate',
            'One native temporal annotation must have one explicit binding.',
          );
        seen.add(key(row.element));
        const native =
          kind === 'constraint'
            ? c.inspection.constraints.find((b) => key(b.element) === key(row.element))
            : this.byObservation.get(key(row.element));
        if (!native)
          c.fail(
            path + '/element',
            'native-timing-annotation-kind',
            'Bind the actual native Constraint or Observation kind.',
          );
        const duration = native!.metaclass.startsWith('Duration'),
          from = this.sample(row.from, path + '/from'),
          to = row.to ? this.sample(row.to, path + '/to') : from;
        if (duration && !row.to)
          c.fail(
            path,
            'native-timing-duration-role',
            'A Duration binding requires explicit from and to samples.',
          );
        if (!duration && row.to)
          c.fail(path + '/to', 'native-timing-time-role', 'A Time binding selects one sample.');
        this.match(native!, from, to, path, duration);
        if (c.compare(from.at, to.at) > 0)
          c.fail(
            path,
            'native-timing-duration-role',
            'A Duration binding has its finish before its start.',
          );
        const value = duration ? c.difference(to.at, from.at) : from.at;
        let label: string;
        if (kind === 'constraint') {
          const constraint = native as NativeTimingConstraint;
          if (constraint.status !== 'closed-literal')
            c.fail(
              path,
              'native-timing-symbolic-plot',
              'Selected symbolic bounds remain inspectable but numeric plotting is inconclusive.',
              'inconclusive',
              row.element,
            );
          if (
            c.compare(value, constraint.minimum.literal!) < 0 ||
            c.compare(value, constraint.maximum.literal!) > 0
          )
            c.fail(
              path,
              'native-timing-bound-violation',
              'The authored numeric assignment contradicts the supported closed native literal bound.',
              'invalid-model',
              row.element,
            );
          label =
            c.name(row.element) +
            ' [' +
            constraint.minimum.literal!.text +
            ' .. ' +
            constraint.maximum.literal!.text +
            '] ' +
            c.data.unit;
        } else label = c.name(row.element) + ' = ' + value.text + ' ' + c.data.unit;
        const o = c.use(row.element),
          annotation: NativeTimingAnnotationBinding = {
            element: row.element,
            ...(o ? { occurrenceId: o.id } : {}),
            kind,
            native: native!,
            from,
            to,
            displayValue: value,
            valueSource: 'view-samples',
            label: c.text(label),
            annotationIndex: this.constraints.length + this.observations.length,
          };
        (kind === 'constraint' ? this.constraints : this.observations).push(annotation);
      }
    const messageIds = new Set<string>();
    for (const [i, row] of (c.data.messages ?? []).entries()) {
      const path = '/timingView/messages/' + i,
        m = c.inspection.basis.messages.find((m) => key(m.element) === key(row.element));
      if (messageIds.has(key(row.element)))
        c.fail(
          path + '/element',
          'native-timing-message-duplicate',
          'One Message glyph requires one explicit native binding.',
        );
      messageIds.add(key(row.element));
      if (!m)
        c.fail(
          path + '/element',
          'native-timing-message-kind',
          'Select an actual Message owned by this Interaction.',
        );
      if (!m!.sendEvent || !m!.receiveEvent)
        c.fail(
          path,
          'native-timing-message-end',
          'Numeric Timing Message links require both known native ends.',
          'inconclusive',
        );
      const send = this.sample(row.send, path + '/send'),
        receive = this.sample(row.receive, path + '/receive');
      if (
        key(send.point) !== key(m!.sendEvent!) ||
        key(receive.point) !== key(m!.receiveEvent!)
      )
        c.fail(
          path,
          'native-timing-message-role',
          'Message links must bind their actual native send and receive points.',
        );
      const o = c.use(row.element);
      this.messages.push({
        element: row.element,
        ...(o ? { occurrenceId: o.id } : {}),
        native: m!,
        send,
        receive,
        diagramIndex: i,
      });
    }
    for (const m of c.inspection.basis.messages)
      if (c.visible.has(key(m.element)) && !messageIds.has(key(m.element)))
        c.fail(
          '/timingView/messages',
          'native-timing-message-binding',
          'A visible Message requires its explicit send/receive glyph binding.',
        );
    c.finish();
  }
  sample(id: string, path: string) {
    this.c.spend();
    const sample = this.bySample.get(id);
    if (!sample)
      this.c.fail(
        path,
        'native-timing-sample-reference',
        'The binding references an unknown explicit sample ID.',
      );
    return sample!;
  }
  resolve(event: UmlModelIdentity, boundary: 'start' | 'finish' | undefined, path: string) {
    const c = this.c;
    c.use(event);
    let f = this.fragments.get(key(event));
    const message = c.inspection.basis.messages.find((m) => key(m.element) === key(event));
    if (f?.start || message) {
      if (!boundary)
        c.fail(
          path,
          'native-timing-sample-phase',
          'An extended native event requires an explicit start/finish boundary.',
        );
      const point = message
        ? boundary === 'start'
          ? message.sendEvent
          : message.receiveEvent
        : boundary === 'start'
          ? f!.start
          : f!.finish;
      if (!point)
        c.fail(
          path,
          'native-timing-event-unavailable',
          'The native event has no complete known boundary for numeric plotting.',
          'inconclusive',
          event,
        );
      f = this.fragments.get(key(point!));
    } else if (boundary && this.fragments.has(key(event))) {
      // An instantaneous event has one point for either firstEvent choice.
      boundary = undefined;
    }
    if (
      !f ||
      (!c.native.catalog.isSubtypeOf(f.metaclass, 'OccurrenceSpecification') &&
        f.metaclass !== 'StateInvariant')
    )
      c.fail(
        path,
        'native-timing-event-unavailable',
        'This native NamedElement has no selected instantaneous or extended-event boundary.',
        'inconclusive',
        event,
      );
    return {
      point: f!.element,
      metaclass: f!.metaclass,
      owner: f!.owner,
      lifeline: f!.covered[0]!,
      ...(boundary ? { boundary } : {}),
    };
  }
  match(
    native: NativeTimingConstraint | NativeTimingObservation,
    from: NativeTimingSampleBinding,
    to: NativeTimingSampleBinding,
    path: string,
    duration: boolean,
  ) {
    const c = this.c;
    if (!duration) {
      const expected = this.resolve(
        native.events[0]!.element,
        native.firstEvents[0] ? 'start' : 'finish',
        path,
      );
      if (key(from.point) !== key(expected.point))
        c.fail(
          path,
          'native-timing-binding-role',
          'The Time binding must select its actual native event boundary.',
        );
      return;
    }
    if (native.events.length === 1) {
      const event = native.events[0]!.element,
        a = this.resolve(event, 'start', path),
        b = this.resolve(event, 'finish', path);
      if (key(from.point) !== key(a.point) || key(to.point) !== key(b.point))
        c.fail(
          path,
          'native-timing-binding-role',
          'Single-event duration must bind the actual native start/finish points.',
        );
    } else
      // The normative UML 2.5.1 XMI ptc/18-01-01 gives firstEvent no
      // ordering. Preserve ordered instantaneous roles and refuse an
      // inferred first/last pairing between two extended events.
      for (const [i, sample] of [from, to].entries()) {
        const event = native.events[i]!.element,
          f = this.fragments.get(key(event));
        if (f?.start || c.inspection.basis.messages.some((m) => key(m.element) === key(event)))
          c.fail(
            path,
            'native-timing-duration-phase',
            'Two extended events have no implemented positional pairing of unordered firstEvent facts.',
            'inconclusive',
          );
        const expected = this.resolve(event, undefined, path);
        if (key(sample.point) !== key(expected.point))
          c.fail(
            path,
            'native-timing-binding-role',
            'Two-event duration retains the actual ordered native instantaneous events.',
          );
      }
  }
  checkOrder(assigned: Map<string, NativeTimingSampleBinding>) {
    const c = this.c,
      edges = new Map<string, Set<string>>(),
      degree = new Map<string, number>();
    const facts = [...c.inspection.basis.orderFacts];
    // UML 2.5.1 §17.2.3.5 evaluates a StateInvariant before the following
    // covered occurrence. The finite check uses each direct native scope.
    for (const scope of c.inspection.basis.scopes) {
      const next = new Map<string, UmlModelIdentity>();
      for (const id of [...scope.fragments].reverse()) {
        c.spend();
        const f = this.fragments.get(key(id))!;
        if (c.native.catalog.isSubtypeOf(f.metaclass, 'OccurrenceSpecification'))
          next.set(key(f.covered[0]!), id);
        else if (f.invariant) {
          const after = next.get(key(f.covered[0]!));
          if (after) {
            this.invariantOrderFacts.push({
              invariant: id,
              nextOccurrence: after,
              scope: scope.element,
              basis: 'ordered-native-scope',
            });
            facts.push({
              before: id,
              after,
              scope: scope.element,
              reason: 'same-scope-lifeline',
            });
          }
        }
      }
    }
    for (const fact of facts) {
      c.spend();
      const a = key(fact.before),
        b = key(fact.after);
      if (!edges.has(a)) edges.set(a, new Set());
      if (!edges.has(b)) edges.set(b, new Set());
      if (!degree.has(a)) degree.set(a, 0);
      if (!degree.has(b)) degree.set(b, 0);
      if (!edges.get(a)!.has(b)) {
        edges.get(a)!.add(b);
        degree.set(b, degree.get(b)! + 1);
      }
    }
    const ready = [...degree].filter(([, n]) => n === 0).map(([id]) => id),
      lower = new Map<string, ExactTimingNumber>();
    let cursor = 0;
    while (cursor < ready.length) {
      c.spend();
      const id = ready[cursor++]!,
        sample = assigned.get(id),
        prior = lower.get(id);
      if (sample && prior && c.compare(sample.at, prior) < 0)
        c.fail(
          '/timingView/samples',
          'native-timing-native-order',
          'Authored times contradict selected native occurrence/Message/GeneralOrdering facts.',
        );
      const bound = sample?.at ?? prior;
      for (const next of edges.get(id)!) {
        c.spend();
        const old = lower.get(next);
        if (bound && (!old || c.compare(bound, old) > 0)) lower.set(next, bound);
        degree.set(next, degree.get(next)! - 1);
        if (degree.get(next) === 0) ready.push(next);
      }
    }
  }
}
