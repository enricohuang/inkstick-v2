import { z } from 'zod';
import {
  NativeAuthoringContext,
  authoringReferenceSchema,
  type AuthoringNode,
} from './native-authoring-context.js';
import {
  named,
  authoringLiteralSchema,
  authorNativeLiteralValue,
} from './native-authoring-members.js';

const strings = z.array(z.string().max(8000)).max(10000);
const opaqueValue = z.strictObject({
  kind: z.literal('Opaque'),
  body: strings,
  languages: strings.optional(),
  type: authoringReferenceSchema.optional(),
  source: named.source,
});
const behavior = z.strictObject({
  ...named,
  body: strings.optional(),
  languages: strings.optional(),
});
const trigger = z.strictObject({ ...named, event: authoringReferenceSchema });
const guard = z.strictObject({
  ...named,
  specification: z.union([authoringLiteralSchema, opaqueValue]),
});
const transition = z.strictObject({
  ...named,
  sourceNode: authoringReferenceSchema,
  targetNode: authoringReferenceSchema,
  transitionKind: z.enum(['external', 'internal', 'local']).optional(),
  triggers: z.array(trigger).max(10000).optional(),
  guard: guard.optional(),
  effect: behavior.optional(),
});
const region = z.strictObject({
  ...named,
  vertices: z.array(z.unknown()).max(10000),
  transitions: z.array(transition).max(10000),
});
const state = z.strictObject({
  ...named,
  kind: z.literal('state'),
  regions: z.array(z.unknown()).max(10000).optional(),
  entry: behavior.optional(),
  exit: behavior.optional(),
  doActivity: behavior.optional(),
  deferrableTriggers: z.array(trigger).max(10000).optional(),
});
const finalState = z.strictObject({ ...named, kind: z.literal('final-state') });
const pseudostate = z.strictObject({
  ...named,
  kind: z.literal('pseudostate'),
  pseudostateKind: z
    .enum(['initial', 'choice', 'junction', 'fork', 'join', 'shallowHistory', 'deepHistory'])
    .optional(),
});
const machine = z.strictObject({
  ...named,
  kind: z.literal('state-machine'),
  regions: z.array(z.unknown()).max(10000),
});
const event = z.strictObject({ ...named, kind: z.literal('any-receive-event') });

function authorBehavior(
  c: NativeAuthoringContext,
  input: z.infer<typeof behavior>,
  owner: AuthoringNode,
  scope: readonly string[],
  role: 'entry' | 'exit' | 'doActivity' | 'effect',
  path: string,
) {
  const b = c.declare(scope, input.alias, 'OpaqueBehavior', path, input.source);
  c.scalar(b, input, ['name']);
  if (input.body !== undefined) b.properties.body = [...input.body];
  if (input.languages !== undefined) b.properties.language = [...input.languages];
  c.attach(owner, role, b);
}
function authorTriggers(
  c: NativeAuthoringContext,
  values: readonly z.infer<typeof trigger>[],
  owner: AuthoringNode,
  scope: readonly string[],
  role: 'trigger' | 'deferrableTrigger',
  path: string,
) {
  for (const [i, t] of values.entries()) {
    const at = path + '/' + i,
      n = c.declare(scope, t.alias, 'Trigger', at, t.source);
    c.scalar(n, t, ['name']);
    c.attach(owner, role, n);
    c.pending.push(() => {
      n.properties.event = [
        c.ref(c.resolve(t.event, scope, at + '/event', 'Event', t.source).element),
      ];
    });
  }
}
function authorRegions(
  c: NativeAuthoringContext,
  input: readonly unknown[],
  owner: AuthoringNode,
  scope: readonly string[],
  path: string,
) {
  for (const [i, raw] of input.entries()) {
    const at = path + '/' + i,
      r = c.parse(region, raw, at),
      n = c.declare(scope, r.alias, 'Region', at, r.source),
      full = [...scope, r.alias];
    c.scalar(n, r, ['name']);
    c.attach(owner, 'region', n);
    for (const [j, rawVertex] of r.vertices.entries()) {
      const vp = at + '/vertices/' + j;
      rejectExpansion(c, rawVertex, vp);
      const v = c.parse(z.union([state, finalState, pseudostate]), rawVertex, vp),
        vertex = c.declare(
          full,
          v.alias,
          v.kind === 'state'
            ? 'State'
            : v.kind === 'final-state'
              ? 'FinalState'
              : 'Pseudostate',
          vp,
          v.source,
        ),
        childScope = [...full, v.alias];
      c.scalar(vertex, v, ['name']);
      c.attach(n, 'subvertex', vertex);
      if (v.kind === 'pseudostate') {
        if (v.pseudostateKind !== undefined) vertex.properties.kind = [v.pseudostateKind];
      } else if (v.kind === 'state') {
        for (const role of ['entry', 'exit', 'doActivity'] as const)
          if (v[role]) authorBehavior(c, v[role]!, vertex, childScope, role, vp + '/' + role);
        authorTriggers(
          c,
          v.deferrableTriggers ?? [],
          vertex,
          childScope,
          'deferrableTrigger',
          vp + '/deferrableTriggers',
        );
        authorRegions(c, v.regions ?? [], vertex, childScope, vp + '/regions');
      }
    }
    for (const [j, t] of r.transitions.entries()) {
      const tp = at + '/transitions/' + j,
        edge = c.declare(full, t.alias, 'Transition', tp, t.source),
        ts = [...full, t.alias];
      c.scalar(edge, t, ['name']);
      if (t.transitionKind !== undefined) edge.properties.kind = [t.transitionKind];
      c.attach(n, 'transition', edge);
      c.pending.push(() => {
        edge.properties.source = [
          c.ref(c.resolve(t.sourceNode, full, tp + '/sourceNode', 'Vertex', t.source).element),
        ];
        edge.properties.target = [
          c.ref(c.resolve(t.targetNode, full, tp + '/targetNode', 'Vertex', t.source).element),
        ];
      });
      authorTriggers(c, t.triggers ?? [], edge, ts, 'trigger', tp + '/triggers');
      if (t.effect) authorBehavior(c, t.effect, edge, ts, 'effect', tp + '/effect');
      if (t.guard) {
        const g = t.guard,
          gs = g.specification,
          gp = tp + '/guard',
          constraint = c.declare(ts, g.alias, 'Constraint', gp, g.source);
        c.scalar(constraint, g, ['name']);
        c.attach(edge, 'guard', constraint);
        let value: AuthoringNode;
        if (gs.kind === 'Opaque') {
          value = c.node(
            constraint.id + '_specification',
            'OpaqueExpression',
            gp + '/specification',
            gs.source ?? g.source,
            'specification',
          );
          value.properties.body = [...gs.body];
          if (gs.languages !== undefined) value.properties.language = [...gs.languages];
          if (gs.type !== undefined)
            c.pending.push(() => {
              value.properties.type = [
                c.ref(
                  c.resolve(
                    gs.type!,
                    ts,
                    gp + '/specification/type',
                    'Type',
                    gs.source ?? g.source,
                  ).element,
                ),
              ];
            });
        } else
          value = authorNativeLiteralValue(
            c,
            gs,
            ts,
            constraint.id + '_specification',
            gp + '/specification',
            g.source,
            'specification',
          );
        c.attach(constraint, 'specification', value);
      }
    }
  }
}
function rejectExpansion(c: NativeAuthoringContext, raw: unknown, path: string) {
  if (!raw || typeof raw !== 'object') return;
  const object = raw as Record<string, unknown>;
  for (const field of ['submachine', 'connection', 'connectionPoint', 'extendedStateMachine'])
    if (Object.hasOwn(object, field))
      c.fail(
        'unsupported-capability',
        'native-authoring-state-expansion',
        path + '/' + field,
        'Submachine,connection-point and inherited-machine expansion are outside the frozen static subset.',
      );
  if (
    [
      'protocol-state-machine',
      'connection-point-reference',
      'entry-point',
      'exit-point',
      'terminate',
    ].includes(String(object.kind))
  )
    c.fail(
      'unsupported-capability',
      'native-authoring-state-kind',
      path + '/kind',
      'This specialized StateMachine/Vertex family is outside the frozen static subset.',
    );
}
/**
 * Retain Region ownership and its native member roles from UML 2.5.1 §§14.2.3.2–4.
 * Transition ends, guards, effects and Triggers remain separate roles
 * for the static projection, per §§14.5.11 and 13.4.11.
 */
export function authorNativeStateMachine(
  c: NativeAuthoringContext,
  input: unknown,
  owner: AuthoringNode,
  scope: readonly string[],
  path: string,
) {
  rejectExpansion(c, input, path);
  const s = c.parse(machine, input, path),
    n = c.declare(scope, s.alias, 'StateMachine', path, s.source);
  c.scalar(n, s, ['name']);
  c.attach(owner, 'packagedElement', n);
  authorRegions(c, s.regions, n, [...scope, s.alias], path + '/regions');
}
export function authorNativeAnyReceiveEvent(
  c: NativeAuthoringContext,
  input: unknown,
  owner: AuthoringNode,
  scope: readonly string[],
  path: string,
) {
  const s = c.parse(event, input, path),
    n = c.declare(scope, s.alias, 'AnyReceiveEvent', path, s.source);
  c.scalar(n, s, ['name']);
  c.attach(owner, 'packagedElement', n);
}
