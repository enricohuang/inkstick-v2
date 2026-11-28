import { z } from 'zod';
import {
  NativeAuthoringContext,
  authoringReferenceSchema,
  type AuthoringNode,
} from './native-authoring-context.js';
import { named } from './native-authoring-members.js';
import {
  authoringInteractionValue,
  authorNativeInteractionValue,
} from './native-authoring-interaction-values.js';
import { timingViewDataSchema } from './timing-view-data.js';
const timeObservation = z.strictObject({
  ...named,
  kind: z.literal('time-observation'),
  event: authoringReferenceSchema,
  firstEvent: z.boolean().optional(),
});
const durationObservation = z.strictObject({
  ...named,
  kind: z.literal('duration-observation'),
  events: z.array(authoringReferenceSchema).max(10000),
  firstEvents: z.array(z.boolean()).max(10000).optional(),
});
const expression = z.strictObject({
  ...named,
  kind: z.enum(['time-expression', 'duration-expression']),
  expression: authoringInteractionValue.optional(),
  observations: z.array(authoringReferenceSchema).max(10000).optional(),
});
const interval = z.strictObject({
  ...named,
  minimum: authoringReferenceSchema,
  maximum: authoringReferenceSchema,
});
const constraintFields = {
  ...named,
  events: z.array(authoringReferenceSchema).max(10000),
  interval,
};
const timeConstraint = z.strictObject({
  ...constraintFields,
  kind: z.literal('time-constraint'),
  firstEvent: z.boolean().optional(),
});
const durationConstraint = z.strictObject({
  ...constraintFields,
  kind: z.literal('duration-constraint'),
  firstEvents: z.array(z.boolean()).max(10000).optional(),
});
const declaration = z.union([
  timeObservation,
  durationObservation,
  expression,
  timeConstraint,
  durationConstraint,
]);
export const nativeTimingAuthoringKinds = new Set([
  'time-observation',
  'duration-observation',
  'time-expression',
  'duration-expression',
  'time-constraint',
  'duration-constraint',
]);
/**
 * Keep native observation events, expression bounds and display samples
 * separate. The existing Timing index checks the distinct event and
 * firstEvent carriers of UML 2.5.1 §§8.6.2.4 and 8.6.4.4.
 */
export function authorNativeTiming(
  c: NativeAuthoringContext,
  input: unknown,
  owner: AuthoringNode,
  scope: readonly string[],
  path: string,
) {
  const s = c.parse(declaration, input, path),
    metaclass = {
      'time-observation': 'TimeObservation',
      'duration-observation': 'DurationObservation',
      'time-expression': 'TimeExpression',
      'duration-expression': 'Duration',
      'time-constraint': 'TimeConstraint',
      'duration-constraint': 'DurationConstraint',
    }[s.kind],
    n = c.declare(scope, s.alias, metaclass, path, s.source),
    full = [...scope, s.alias];
  c.scalar(n, s, ['name']);
  c.attach(
    owner,
    s.kind === 'time-constraint' || s.kind === 'duration-constraint'
      ? 'ownedRule'
      : 'packagedElement',
    n,
  );
  if (s.kind === 'time-observation') {
    if (s.firstEvent !== undefined) n.properties.firstEvent = [s.firstEvent];
    c.pending.push(() => {
      n.properties.event = [
        c.ref(c.resolve(s.event, scope, path + '/event', 'NamedElement', s.source).element),
      ];
    });
  } else if (s.kind === 'duration-observation') {
    if (s.firstEvents !== undefined) n.properties.firstEvent = [...s.firstEvents];
    c.pending.push(() => {
      n.properties.event = s.events.map((r, i) =>
        c.ref(c.resolve(r, scope, path + '/events/' + i, 'NamedElement', s.source).element),
      );
    });
  } else if (s.kind === 'time-expression' || s.kind === 'duration-expression') {
    if (s.expression)
      authorNativeInteractionValue(c, s.expression, n, full, 'expr', path + '/expression');
    if (s.observations !== undefined)
      c.pending.push(() => {
        n.properties.observation = s.observations!.map((r, i) =>
          c.ref(
            c.resolve(r, scope, path + '/observations/' + i, 'Observation', s.source).element,
          ),
        );
      });
  } else if (s.kind === 'time-constraint' || s.kind === 'duration-constraint') {
    if (s.kind === 'time-constraint' && s.firstEvent !== undefined)
      n.properties.firstEvent = [s.firstEvent];
    if (s.kind === 'duration-constraint' && s.firstEvents !== undefined)
      n.properties.firstEvent = [...s.firstEvents];
    c.pending.push(() => {
      n.properties.constrainedElement = s.events.map((r, i) =>
        c.ref(c.resolve(r, scope, path + '/events/' + i, 'Element', s.source).element),
      );
    });
    const duration = s.kind === 'duration-constraint',
      v = s.interval,
      vp = path + '/interval',
      a = c.declare(
        full,
        v.alias,
        duration ? 'DurationInterval' : 'TimeInterval',
        vp,
        v.source,
      );
    c.scalar(a, v, ['name']);
    c.attach(n, 'specification', a);
    c.pending.push(() => {
      for (const [field, r] of [
        ['min', v.minimum],
        ['max', v.maximum],
      ] as const)
        a.properties[field] = [
          c.ref(
            c.resolve(
              r,
              full,
              vp + '/' + (field === 'min' ? 'minimum' : 'maximum'),
              duration ? 'Duration' : 'TimeExpression',
              v.source,
            ).element,
          ),
        ];
    });
  }
}
const canonical = timingViewDataSchema.shape;
const annotation = z.strictObject({
  element: authoringReferenceSchema,
  from: z.string().min(1).max(256),
  to: z.string().min(1).max(256).optional(),
});
export const authoringTimingViewSchema = timingViewDataSchema.extend({
  version: z.literal(1),
  lifelineOrder: z.array(authoringReferenceSchema).max(64).optional(),
  samples: z
    .array(canonical.samples.element.extend({ element: authoringReferenceSchema }))
    .max(256),
  segments: z
    .array(
      canonical.segments
        .unwrap()
        .element.extend({
          lifeline: authoringReferenceSchema,
          invariant: authoringReferenceSchema,
        }),
    )
    .max(256)
    .optional(),
  constraints: z.array(annotation).max(256).optional(),
  observations: z.array(annotation).max(256).optional(),
  messages: z
    .array(canonical.messages.unwrap().element.extend({ element: authoringReferenceSchema }))
    .max(256)
    .optional(),
});
/** Resolve authoring aliases into the canonical coordinate-free Timing carrier. */
export function authorNativeTimingView(
  c: NativeAuthoringContext,
  v: z.infer<typeof authoringTimingViewSchema>,
  path: string,
) {
  const ref = (r: z.infer<typeof authoringReferenceSchema>, at: string, kind?: string) =>
    c.resolve(r, [], path + at, kind).element;
  return {
    version: 1,
    unit: v.unit,
    window: { ...v.window },
    ...(v.lifelineOrder
      ? {
          lifelineOrder: v.lifelineOrder.map((r, i) =>
            ref(r, '/lifelineOrder/' + i, 'Lifeline'),
          ),
        }
      : {}),
    samples: v.samples.map((s, i) => ({
      ...s,
      element: ref(s.element, '/samples/' + i + '/element', 'NamedElement'),
    })),
    ...(v.segments
      ? {
          segments: v.segments.map((s, i) => ({
            ...s,
            lifeline: ref(s.lifeline, '/segments/' + i + '/lifeline', 'Lifeline'),
            invariant: ref(s.invariant, '/segments/' + i + '/invariant', 'StateInvariant'),
          })),
        }
      : {}),
    ...(v.constraints
      ? {
          constraints: v.constraints.map((s, i) => ({
            ...s,
            element: ref(s.element, '/constraints/' + i + '/element', 'Constraint'),
          })),
        }
      : {}),
    ...(v.observations
      ? {
          observations: v.observations.map((s, i) => ({
            ...s,
            element: ref(s.element, '/observations/' + i + '/element', 'Observation'),
          })),
        }
      : {}),
    ...(v.messages
      ? {
          messages: v.messages.map((s, i) => ({
            ...s,
            element: ref(s.element, '/messages/' + i + '/element', 'Message'),
          })),
        }
      : {}),
  };
}
