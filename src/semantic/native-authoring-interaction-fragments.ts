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
const covered = z.array(authoringReferenceSchema).max(10000);
const occurrence = z.strictObject({
  ...named,
  kind: z.enum(['message-occurrence', 'destruction-occurrence', 'execution-occurrence']),
  covered: authoringReferenceSchema,
  execution: authoringReferenceSchema.optional(),
});
const execution = z.strictObject({
  ...named,
  kind: z.enum(['behavior-execution', 'action-execution']),
  covered: authoringReferenceSchema,
  start: authoringReferenceSchema,
  finish: authoringReferenceSchema,
  behavior: authoringReferenceSchema.optional(),
  action: authoringReferenceSchema.optional(),
});
const use = z.strictObject({
  ...named,
  kind: z.literal('interaction-use'),
  covered,
  refersTo: authoringReferenceSchema,
  arguments: z.array(authoringInteractionValue).max(10000).optional(),
});
const guard = z.strictObject({ ...named, specification: authoringInteractionValue });
const operand = z.strictObject({
  ...named,
  covered,
  fragments: z.array(z.unknown()).max(10000),
  guard: guard.optional(),
});
const combined = z.strictObject({
  ...named,
  kind: z.literal('combined-fragment'),
  operator: z.enum(['alt', 'opt', 'loop', 'par']),
  covered,
  operands: z.array(operand).max(10000),
});
const invariant = z.strictObject({
  ...named,
  kind: z.literal('state-invariant'),
  covered: authoringReferenceSchema,
  invariant: guard,
});
const fragment = z.union([occurrence, execution, use, combined, invariant]);

/**
 * Native order belongs to the Interaction or Operand that owns the fragment.
 * An Execution may reference separate occurrences for its start and finish.
 * See UML 2.5.1 §§17.2.3.2–4 and 17.12.3.
 */
export function authorNativeInteractionFragments(
  c: NativeAuthoringContext,
  input: readonly unknown[],
  owner: AuthoringNode,
  scope: readonly string[],
  path: string,
) {
  for (const [i, raw] of input.entries()) {
    const at = path + '/' + i,
      record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : undefined;
    if (record && ['gate', 'continuation'].includes(String(record.kind)))
      c.fail(
        'unsupported-capability',
        'native-authoring-interaction-fragment',
        at + '/kind',
        'This fragment family is outside the frozen static Sequence authoring subset.',
      );
    if (
      record?.kind === 'combined-fragment' &&
      typeof record.operator === 'string' &&
      !['alt', 'opt', 'loop', 'par'].includes(record.operator)
    )
      c.fail(
        'unsupported-capability',
        'native-authoring-interaction-operator',
        at + '/operator',
        'Only alt/opt/loop/par are in the frozen static Sequence subset.',
      );
    const f = c.parse(fragment, raw, at),
      metaclass = {
        'message-occurrence': 'MessageOccurrenceSpecification',
        'destruction-occurrence': 'DestructionOccurrenceSpecification',
        'execution-occurrence': 'ExecutionOccurrenceSpecification',
        'behavior-execution': 'BehaviorExecutionSpecification',
        'action-execution': 'ActionExecutionSpecification',
        'interaction-use': 'InteractionUse',
        'combined-fragment': 'CombinedFragment',
        'state-invariant': 'StateInvariant',
      }[f.kind],
      n = c.declare(scope, f.alias, metaclass, at, f.source),
      full = [...scope, f.alias];
    c.scalar(n, f, ['name']);
    c.attach(owner, 'fragment', n);
    const lives =
      typeof f.covered === 'string' || !Array.isArray(f.covered) ? [f.covered] : f.covered;
    c.pending.push(() => {
      n.properties.covered = lives.map((r, j) =>
        c.ref(
          c.resolve(
            r,
            scope,
            at + '/covered' + (Array.isArray(f.covered) ? '/' + j : ''),
            'Lifeline',
            f.source,
          ).element,
        ),
      );
    });
    if (f.kind === 'execution-occurrence') {
      if (f.execution !== undefined)
        c.pending.push(() => {
          n.properties.execution = [
            c.ref(
              c.resolve(
                f.execution!,
                scope,
                at + '/execution',
                'ExecutionSpecification',
                f.source,
              ).element,
            ),
          ];
        });
    } else if (f.kind === 'message-occurrence' || f.kind === 'destruction-occurrence') {
      if (f.execution !== undefined)
        c.fail(
          'invalid-model',
          'native-authoring-execution-role',
          at + '/execution',
          'Only an ExecutionOccurrenceSpecification selects an execution.',
          f.source,
        );
    } else if (f.kind === 'behavior-execution' || f.kind === 'action-execution') {
      for (const field of ['start', 'finish'] as const)
        c.pending.push(() => {
          n.properties[field] = [
            c.ref(
              c.resolve(f[field], scope, at + '/' + field, 'OccurrenceSpecification', f.source)
                .element,
            ),
          ];
        });
      for (const role of ['behavior', 'action'] as const)
        if (f[role] !== undefined) {
          if ((role === 'behavior') !== (f.kind === 'behavior-execution'))
            c.fail(
              'invalid-model',
              'native-authoring-execution-role',
              at + '/' + role,
              'Use the actual native behavior/action role for this ExecutionSpecification kind.',
              f.source,
            );
          c.pending.push(() => {
            n.properties[role] = [
              c.ref(
                c.resolve(
                  f[role]!,
                  scope,
                  at + '/' + role,
                  role === 'behavior' ? 'Behavior' : 'Action',
                  f.source,
                ).element,
              ),
            ];
          });
        }
    } else if (f.kind === 'interaction-use') {
      c.pending.push(() => {
        n.properties.refersTo = [
          c.ref(
            c.resolve(f.refersTo, scope, at + '/refersTo', 'Interaction', f.source).element,
          ),
        ];
      });
      for (const [j, a] of (f.arguments ?? []).entries())
        authorNativeInteractionValue(c, a, n, full, 'argument', at + '/arguments/' + j);
    } else if (f.kind === 'state-invariant') {
      const g = f.invariant,
        gp = at + '/invariant',
        constraint = c.declare(full, g.alias, 'Constraint', gp, g.source);
      c.scalar(constraint, g, ['name']);
      c.attach(n, 'invariant', constraint);
      authorNativeInteractionValue(
        c,
        g.specification,
        constraint,
        [...full, g.alias],
        'specification',
        gp + '/specification',
      );
    } else if (f.kind === 'combined-fragment') {
      n.properties.interactionOperator = [f.operator];
      for (const [j, o] of f.operands.entries()) {
        const op = at + '/operands/' + j,
          child = c.declare(full, o.alias, 'InteractionOperand', op, o.source),
          os = [...full, o.alias];
        c.scalar(child, o, ['name']);
        c.attach(n, 'operand', child);
        c.pending.push(() => {
          child.properties.covered = o.covered.map((r, k) =>
            c.ref(c.resolve(r, os, op + '/covered/' + k, 'Lifeline', o.source).element),
          );
        });
        if (o.guard) {
          const g = o.guard,
            gp = op + '/guard',
            constraint = c.declare(os, g.alias, 'InteractionConstraint', gp, g.source);
          c.scalar(constraint, g, ['name']);
          c.attach(child, 'guard', constraint);
          authorNativeInteractionValue(
            c,
            g.specification,
            constraint,
            [...os, g.alias],
            'specification',
            gp + '/specification',
          );
        }
        authorNativeInteractionFragments(c, o.fragments, child, os, op + '/fragments');
      }
    }
  }
}
