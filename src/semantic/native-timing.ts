import { z } from 'zod';
import { immutableData } from './immutable.js';
import type { UmlModelWorkspace } from './workspace.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  NativeInteractionContext,
  nativeInteractionIdentitySchema,
  type NativeInteractionTrustedContext,
  interactionKey as key,
  type NativeInteractionOptions,
  type NativeInteractionValue,
} from './native-interaction-context.js';
import {
  NativeInteractionViewIndex,
  type NativeInteractionDescription,
} from './native-interaction.js';
import {
  nativeTimingLiteral,
  compareNativeTimingLiterals,
  type NativeTimingLiteral,
} from './native-timing-literals.js';
export type { NativeTimingLiteral } from './native-timing-literals.js';
export interface NativeTimingOptions extends NativeInteractionOptions {
  readonly temporalElements?: readonly UmlModelIdentity[];
}
export interface NativeTimingEvent {
  readonly element: UmlModelIdentity;
  readonly metaclass: string;
  readonly inSelectedInteraction: boolean;
}
export interface NativeTimingObservation {
  readonly element: UmlModelIdentity;
  readonly metaclass: 'TimeObservation' | 'DurationObservation';
  readonly events: readonly NativeTimingEvent[];
  readonly firstEvents: readonly boolean[];
  readonly firstEventOrder: 'scalar' | 'native-unordered';
}
export interface NativeTimingExpression {
  readonly element: UmlModelIdentity;
  readonly metaclass: 'TimeExpression' | 'Duration';
  readonly observations: readonly UmlModelIdentity[];
  readonly expression?: NativeInteractionValue;
  readonly status: 'literal' | 'symbolic';
  readonly literal?: NativeTimingLiteral;
}
export interface NativeTimingConstraint {
  readonly element: UmlModelIdentity;
  readonly metaclass: 'TimeConstraint' | 'DurationConstraint';
  readonly events: readonly NativeTimingEvent[];
  readonly firstEvents: readonly boolean[];
  readonly firstEventOrder: 'scalar' | 'native-unordered';
  readonly interval: UmlModelIdentity;
  readonly minimum: NativeTimingExpression;
  readonly maximum: NativeTimingExpression;
  readonly status: 'closed-literal' | 'symbolic';
}
export interface NativeTimingDescription {
  readonly workspace: UmlModelWorkspace;
  readonly interaction: UmlModelIdentity;
  readonly basis: NativeInteractionDescription;
  readonly invariants: readonly {
    readonly element: UmlModelIdentity;
    readonly owner: UmlModelIdentity;
    readonly covered: UmlModelIdentity;
    readonly constraint: UmlModelIdentity;
    readonly specification: NativeInteractionValue;
  }[];
  readonly observations: readonly NativeTimingObservation[];
  readonly expressions: readonly NativeTimingExpression[];
  readonly constraints: readonly NativeTimingConstraint[];
  readonly work: {
    readonly maxInteractionSteps: number;
    readonly usedInteractionSteps: number;
  };
  readonly capabilities: {
    readonly nativeTimingInspection: true;
    readonly literalArithmetic: 'bounded-exact-decimal';
    readonly inferredPersistentState: false;
    readonly numericPlotting: false;
    readonly unitConversion: false;
    readonly generalConstraintSolver: false;
    readonly traceExecution: false;
    readonly fullModelValidation: false;
  };
}
/** Inspects temporal roles and exact intervals for one qualified Interaction. */
export class NativeTimingViewIndex {
  readonly bindings: NativeInteractionViewIndex['bindings'];
  readonly description: NativeTimingDescription;
  constructor(
    workspace: UmlModelWorkspace,
    options: NativeTimingOptions,
    trusted?: NativeInteractionTrustedContext,
  ) {
    const c = new NativeInteractionContext(workspace, options, trusted),
      selection = z
        .array(nativeInteractionIdentitySchema)
        .max(256)
        .safeParse(options.temporalElements ?? []);
    if (!selection.success)
      c.fail(
        undefined,
        '/options/temporalElements',
        'native-timing-selection',
        selection.error.message,
        'malformed-transport',
      );
    const seen = new Set<string>();
    for (const id of selection.data!) {
      if (seen.has(key(id)))
        c.fail(
          undefined,
          '/options/temporalElements',
          'native-timing-selection',
          'Temporal element selections must be unique.',
          'malformed-transport',
        );
      seen.add(key(id));
    }
    const index = new NativeInteractionViewIndex(
        c.bound.document,
        { ...options, interaction: { ...options.interaction } },
        {
          bound: c.bound,
          work: c.work,
          allowStateInvariants: true,
        },
      ),
      basis = index.description;
    this.bindings = c.bound;
    const inside = new Set([
      key(options.interaction),
      ...basis.lifelines.map((l) => key(l.element)),
      ...basis.messages.map((m) => key(m.element)),
      ...basis.fragments.map((f) => key(f.element)),
    ]);
    const event = (id: UmlModelIdentity): NativeTimingEvent => {
      const node = c.node(id);
      return {
        element: id,
        metaclass: node.metaclass,
        inSelectedInteraction: inside.has(key(id)),
      };
    };
    // UML 2.5.1 §§8.6.2.4 and 8.6.4.4 describe firstEvent positionally.
    // The normative XMI ptc/18-01-01 declares the Boolean property unordered
    // and unique. Preserve that fact set while retaining the events' order.
    const firstEvents = (id: UmlModelIdentity, count: number, duration: boolean) => {
      const raw = c.node(id).properties.firstEvent ?? [];
      c.spend(raw.length + 1);
      if (duration && raw.length !== (count === 2 ? 2 : 0))
        c.fail(
          id,
          'firstEvent',
          c.node(id).metaclass + '-first_event_multiplicity',
          'Two native events require two firstEvent facts;one event requires none.',
        );
      if (raw.some((v) => typeof v !== 'boolean'))
        c.fail(
          id,
          'firstEvent',
          'native-timing-first-event',
          'firstEvent requires native Boolean facts.',
        );
      if (duration) {
        if (new Set(raw).size !== raw.length)
          c.fail(
            id,
            'firstEvent',
            'native-timing-first-event-unique',
            'The native unordered firstEvent property is unique;duplicate facts do not create two roles.',
          );
        return [...(raw as boolean[])].sort((a, b) => Number(a) - Number(b));
      }
      return [c.scalar(id, 'firstEvent') as boolean];
    };
    const observations = new Map<string, NativeTimingObservation>(),
      expressions = new Map<string, NativeTimingExpression>();
    const observation = (id: UmlModelIdentity) => {
      const known = observations.get(key(id));
      if (known) return known;
      const metaclass = c.node(id).metaclass;
      if (!['TimeObservation', 'DurationObservation'].includes(metaclass))
        c.fail(
          id,
          '',
          'native-timing-observation-kind',
          'Select an actual native TimeObservation or DurationObservation.',
        );
      const duration = metaclass === 'DurationObservation',
        ids = duration ? c.ordered(id, 'event') : c.refs(id, 'event');
      if (ids.length < 1 || ids.length > (duration ? 2 : 1))
        c.fail(
          id,
          'event',
          'native-timing-observation-cardinality',
          'TimeObservation needs one native event;DurationObservation needs one or two.',
        );
      const result: NativeTimingObservation = {
        element: id,
        metaclass: metaclass as NativeTimingObservation['metaclass'],
        events: ids.map(event),
        firstEvents: firstEvents(id, ids.length, duration),
        firstEventOrder: duration ? 'native-unordered' : 'scalar',
      };
      observations.set(key(id), result);
      return result;
    };
    const expression = (id: UmlModelIdentity): NativeTimingExpression => {
      const known = expressions.get(key(id));
      if (known) return known;
      const metaclass = c.node(id).metaclass;
      if (!['TimeExpression', 'Duration'].includes(metaclass))
        c.fail(
          id,
          '',
          'native-timing-expression-kind',
          'Select an actual native TimeExpression or Duration.',
        );
      const expr = c.one(id, 'expr'),
        refs = c.refs(id, 'observation'),
        duration = metaclass === 'Duration';
      // UML 2.5.1 §§8.6.1.5 and 8.6.19.5 require a matching observation
      // when Duration or TimeExpression has no ValueSpecification.
      if (
        !expr &&
        (refs.length !== 1 ||
          !c.catalog.isSubtypeOf(
            c.node(refs[0]!).metaclass,
            duration ? 'DurationObservation' : 'TimeObservation',
          ))
      )
        c.fail(
          id,
          'observation',
          metaclass + '-no_expr_requires_observation',
          'A temporal expression without expr requires one observation of its native temporal kind.',
        );
      for (const ref of refs) observation(ref);
      let value: NativeInteractionValue | undefined, literal: NativeTimingLiteral | undefined;
      if (expr) {
        c.requireOwner(expr, id);
        value = c.value(expr);
        if (['LiteralInteger', 'LiteralReal', 'LiteralUnlimitedNatural'].includes(value.metaclass)) {
          const atom = c.scalar(expr, 'value');
          const text =
            atom && typeof atom === 'object' && ('integer' in atom || 'real' in atom)
              ? 'integer' in atom
                ? atom.integer
                : atom.real
              : undefined;
          if (atom && typeof atom === 'object' && 'unlimited' in atom)
            c.fail(
              expr, 'value', 'native-timing-infinite-literal',
              'Unlimited native values are outside finite Timing plotting.', 'unsupported-capability',
            );
          if (text === undefined)
            c.fail(
              expr,
              'value',
              'native-timing-literal-kind',
              'A temporal literal requires its exact integer/real atom.',
            );
          literal = nativeTimingLiteral(
            expr,
            value.metaclass === 'LiteralInteger' ? 'integer' : value.metaclass === 'LiteralReal' ? 'real' : 'unlimitedNatural',
            text!,
            {
              spend: (n) => c.spend(n),
              limit: (message) =>
                c.fail(expr, 'value', 'native-timing-literal-limit', message, 'inconclusive'),
              negative: () =>
                c.fail(
                  expr,
                  'value',
                  'native-timing-negative-literal',
                  'Negative native temporal literals are outside the finite nonnegative adapter.',
                  'unsupported-capability',
                ),
            },
          );
        }
      }
      const result: NativeTimingExpression = {
        element: id,
        metaclass: metaclass as NativeTimingExpression['metaclass'],
        observations: refs,
        ...(value ? { expression: value } : {}),
        status: literal ? 'literal' : 'symbolic',
        ...(literal ? { literal } : {}),
      };
      expressions.set(key(id), result);
      return result;
    };
    const constraints: NativeTimingConstraint[] = [];
    const constraint = (id: UmlModelIdentity) => {
      const metaclass = c.node(id).metaclass,
        duration = metaclass === 'DurationConstraint',
        ids = c.ordered(id, 'constrainedElement');
      if (ids.length < 1 || ids.length > (duration ? 2 : 1))
        c.fail(
          id,
          'constrainedElement',
          metaclass +
            (duration ? '-has_one_or_two_constrainedElements' : '-has_one_constrainedElement'),
          'Select the exact native Time/DurationConstraint event cardinality.',
        );
      const interval = c.one(id, 'specification', true)!;
      c.requireOwner(interval, id);
      if (c.node(interval).metaclass !== (duration ? 'DurationInterval' : 'TimeInterval'))
        c.fail(
          interval,
          '',
          'native-timing-interval-kind',
          'A temporal Constraint requires its native matching interval kind.',
        );
      const min = c.one(interval, 'min', true)!,
        max = c.one(interval, 'max', true)!;
      if (
        c.node(min).metaclass !== (duration ? 'Duration' : 'TimeExpression') ||
        c.node(max).metaclass !== (duration ? 'Duration' : 'TimeExpression')
      )
        c.fail(
          interval,
          'min',
          'native-timing-interval-bound-kind',
          'Interval bounds require the matching native TimeExpression/Duration kind.',
        );
      // UML 2.5.1 §§8.6.3.4 and 8.6.20.4 specialize the interval bounds.
      // Compare the exact amounts before any presentation rounding.
      const minimum = expression(min);
      const maximum = expression(max);
      if (
        minimum.literal &&
        maximum.literal &&
        compareNativeTimingLiterals(minimum.literal, maximum.literal, (n) => c.spend(n)) > 0
      )
        c.fail(
          interval,
          'min',
          'native-timing-interval-order',
          'The selected closed literal interval has its minimum above its maximum.',
        );
      constraints.push({
        element: id,
        metaclass: metaclass as NativeTimingConstraint['metaclass'],
        events: ids.map(event),
        firstEvents: firstEvents(id, ids.length, duration),
        firstEventOrder: duration ? 'native-unordered' : 'scalar',
        interval,
        minimum,
        maximum,
        status: minimum.literal && maximum.literal ? 'closed-literal' : 'symbolic',
      });
    };
    for (const id of selection.data!) {
      c.spend();
      const kind = c.node(id).metaclass;
      if (kind === 'TimeObservation' || kind === 'DurationObservation') observation(id);
      else if (kind === 'TimeExpression' || kind === 'Duration') expression(id);
      else if (kind === 'TimeConstraint' || kind === 'DurationConstraint') constraint(id);
      else
        c.fail(
          id,
          '',
          'native-timing-selection-kind',
          'The finite temporal selection requires observations,temporal expressions or temporal Constraints.',
          'unsupported-capability',
        );
    }
    this.description = immutableData({
      workspace: c.bound.document,
      interaction: basis.interaction,
      basis,
      invariants: basis.fragments.flatMap((f) =>
        f.invariant
          ? [{ element: f.element, owner: f.owner, covered: f.covered[0]!, ...f.invariant }]
          : [],
      ),
      observations: [...observations.values()],
      expressions: [...expressions.values()],
      constraints,
      work: { maxInteractionSteps: c.max, usedInteractionSteps: c.used },
      capabilities: {
        nativeTimingInspection: true,
        literalArithmetic: 'bounded-exact-decimal',
        inferredPersistentState: false,
        numericPlotting: false,
        unitConversion: false,
        generalConstraintSolver: false,
        traceExecution: false,
        fullModelValidation: false,
      },
    });
    Object.freeze(this);
  }
}
export function describeNativeTiming(
  workspace: UmlModelWorkspace,
  options: NativeTimingOptions,
) {
  return new NativeTimingViewIndex(workspace, options).description;
}
