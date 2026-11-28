import type { NativeProfileCaptionBinding } from './profile-captions.js';
import { nativeViewProfileCaptions } from './native-view-profile-captions.js';
import {
  TimingSchema,
  type TimingDiagram,
  type TimingTrack,
  type TimingValue,
} from '../model.js';
import { immutableData } from './immutable.js';
import type { UmlModelWorkspace } from './workspace.js';
import type { NativeInteractionTrustedContext } from './native-interaction-context.js';
import {
  TimingViewContext,
  timingIdentityKey as key,
  type NativeTimingViewOptions,
  type NativeTimingLifelineBinding,
} from './timing-view-context.js';
import {
  TimingViewBindings,
  type NativeTimingSampleBinding,
  type NativeTimingSegmentBinding,
  type NativeTimingAnnotationBinding,
  type NativeTimingMessageBinding,
  type NativeTimingInvariantOrderFact,
} from './timing-view-bindings.js';
export type {
  NativeTimingViewOptions,
  NativeTimingLifelineBinding,
} from './timing-view-context.js';
export type {
  NativeTimingSampleBinding,
  NativeTimingSegmentBinding,
  NativeTimingAnnotationBinding,
  NativeTimingMessageBinding,
  NativeTimingInvariantOrderFact,
} from './timing-view-bindings.js';
export interface NativeTimingViewProjection {
  readonly profileApplications?: readonly NativeProfileCaptionBinding[];
  readonly workspace: UmlModelWorkspace;
  readonly viewId: string;
  readonly interaction: NativeTimingViewOptions['interaction'];
  readonly interactionBinding: {
    readonly element: NativeTimingViewOptions['interaction'];
    readonly occurrenceId: string;
    readonly nativeOwner?: NativeTimingViewOptions['interaction'];
  };
  readonly unit: string;
  readonly window: TimingViewContext['window'];
  readonly geometry: {
    readonly origin: TimingViewContext['window']['from'];
    readonly coordinateSystem: 'relative-to-view-window';
    readonly numericPositionsAreNativeFacts: false;
  };
  readonly diagram: TimingDiagram;
  readonly lifelines: readonly NativeTimingLifelineBinding[];
  readonly samples: readonly NativeTimingSampleBinding[];
  readonly segments: readonly NativeTimingSegmentBinding[];
  readonly constraints: readonly NativeTimingAnnotationBinding[];
  readonly observations: readonly NativeTimingAnnotationBinding[];
  readonly messages: readonly NativeTimingMessageBinding[];
  readonly inspection: TimingViewContext['inspection'];
  readonly invariantOrderFacts: readonly NativeTimingInvariantOrderFact[];
  readonly nativeOrderFacts: TimingViewContext['inspection']['basis']['orderFacts'];
  readonly work: {
    readonly maxInteractionSteps: number;
    readonly usedInteractionSteps: number;
  };
  readonly capabilities: {
    readonly staticTimingProjection: true;
    readonly inferredNativeTimes: false;
    readonly inferredPersistentState: false;
    readonly unitConversion: false;
    readonly generalConstraintSolver: false;
    readonly traceExecution: false;
    readonly fullModelValidation: false;
  };
}
/** Project explicit samples and intervals into measured Timing JSON. */
export function projectNativeTimingView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeTimingViewOptions,
): NativeTimingViewProjection {
  return projectTimingView(workspace, viewId, options);
}
export function projectBoundNativeTimingView(
  bound: NativeInteractionTrustedContext['bound'],
  viewId: string,
  options: NativeTimingViewOptions,
  work: NativeInteractionTrustedContext['work'],
): NativeTimingViewProjection {
  return projectTimingView(bound.document, viewId, options, { bound, work });
}
function projectTimingView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeTimingViewOptions,
  trusted?: NativeInteractionTrustedContext,
): NativeTimingViewProjection {
  const c = new TimingViewContext(workspace, viewId, options, trusted),
    b = new TimingViewBindings(c),
    gap: TimingValue = { kind: 'gap' };
  const profiles = nativeViewProfileCaptions(
    c.bound.document.model, options, amount => c.spend(amount), c.native.max,
  );
  const tracks: TimingTrack[] = c.lifelines.map((life) => {
    const segments = b.segments
        .filter((s) => key(s.lifeline) === key(life.element))
        .sort((a, d) => {
          c.spend();
          return c.compare(a.from, d.from);
        }),
      states = new Map<string, string>(),
      changes = new Map<number, TimingValue>();
    for (const s of segments) {
      c.spend();
      states.set(s.stateToken, c.text(s.caption));
      changes.set(s.fromPosition, s.stateToken);
      changes.set(s.toPosition, gap);
    }
    const initial = changes.get(0) ?? gap;
    changes.delete(0);
    return {
      id: life.presentationId,
      label: profiles
        ? c.text(profiles.label(life.element, life.presentationId, life.occurrenceId, life.label))
        : life.label,
      mode: 'robust',
      states: [...states.keys()],
      stateLabels: Object.fromEntries(states),
      initial,
      changes: [...changes]
        .sort(([a], [d]) => {
          c.spend();
          return a - d;
        })
        .map(([at, state]) => ({ at, state })),
    };
  });
  const point = (sample: NativeTimingSampleBinding) => ({
      track: c.life(sample.lifeline).presentationId,
      at: sample.position,
    }),
    notes = b.samples.map((s) => ({
      ...point(s),
      label: s.label,
      position: 'top' as const,
      shape: 'plain' as const,
    })),
    annotations = [...b.constraints, ...b.observations].map((a) => ({
      from: point(a.from),
      to: point(a.to),
      label: a.label,
    })),
    messages = b.messages.map((m) => {
      const argumentsCaption = m.native.arguments.length
        ? '(' + m.native.arguments.map(argument => argument.caption).join(', ') + ')' : '';
      const value = m.native.name + argumentsCaption;
      return {
        from: point(m.send),
        to: point(m.receive),
        label: c.text(profiles?.label(
          m.element, 'timing-message:' + viewId + ':' + m.diagramIndex,
          m.occurrenceId ?? viewId, value,
        ) ?? value),
      };
    });
  // Keep authored labels on their relative numeric positions. The
  // same labels remain verbatim in the native sample bindings.
  const ticks = new Map<number, string>([
    [0, c.data.window.from],
    [c.duration, c.data.window.to],
  ]);
  for (const s of b.samples) {
    c.spend();
    if (!ticks.has(s.position)) ticks.set(s.position, s.at.text);
  }
  const title = c.view.title === undefined ? c.name(options.interaction) : c.text(c.view.title);
  const parsed = TimingSchema.safeParse({
    type: 'timing',
    umlVersion: '2.5.1',
    textFormat: 'plain',
    title: profiles ? c.text(profiles.label(
      options.interaction, 'timing-title:' + viewId, c.rootOccurrence.id, title, 'view-title',
    )) : title,
    startTime: 0,
    duration: c.duration,
    unit: c.text(c.data.unit),
    tracks,
    constraints: annotations,
    messages,
    notes,
    timeAxis: 'manual',
    timeTicks: [...ticks]
      .sort(([a], [d]) => a - d)
      .map(([at, label]) => ({ at, label: c.text(label) })),
    ...(options.theme === undefined ? {} : { theme: options.theme }),
    ...(options.seed === undefined ? {} : { seed: options.seed }),
  });
  if (!parsed.success)
    c.fail(
      '/timingView',
      'native-timing-presentation-shape',
      parsed.error.message,
      'malformed-transport',
    );
  return immutableData({
    workspace: c.bound.document,
    viewId,
    interaction: c.inspection.interaction,
    interactionBinding: {
      element: c.inspection.interaction,
      occurrenceId: c.rootOccurrence.id,
      nativeOwner: c.bound.ownership().ownerOf(c.inspection.interaction),
    },
    unit: c.data.unit,
    window: c.window,
    geometry: {
      origin: c.window.from,
      coordinateSystem: 'relative-to-view-window',
      numericPositionsAreNativeFacts: false,
    },
    diagram: parsed.data!,
    lifelines: c.lifelines,
    samples: b.samples,
    segments: b.segments,
    constraints: b.constraints,
    observations: b.observations,
    messages: b.messages,
    inspection: c.inspection,
    nativeOrderFacts: c.inspection.basis.orderFacts,
    invariantOrderFacts: b.invariantOrderFacts,
    work: { maxInteractionSteps: c.native.max, usedInteractionSteps: c.native.used },
    ...(profiles ? { profileApplications: profiles.bindings } : {}),
    capabilities: {
      staticTimingProjection: true,
      inferredNativeTimes: false,
      inferredPersistentState: false,
      unitConversion: false,
      generalConstraintSolver: false,
      traceExecution: false,
      fullModelValidation: false,
    },
  });
}
