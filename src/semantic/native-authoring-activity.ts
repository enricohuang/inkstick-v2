import { z } from 'zod';
import {
  NativeAuthoringContext,
  authoringReferenceSchema,
  authoringSourceSchema,
  type AuthoringNode,
} from './native-authoring-context.js';
import {
  named,
  parameter,
  authoringLiteralSchema,
  authorNativeLiteralValue,
  authorTypedMember,
  authorMemberReferences,
} from './native-authoring-members.js';

const opaque = z.strictObject({
  kind: z.literal('Opaque'),
  body: z.array(z.string().max(8000)).max(10000),
  languages: z.array(z.string().max(8000)).max(10000).optional(),
  type: authoringReferenceSchema.optional(),
  source: authoringSourceSchema.optional(),
});
// UML 2.5.1 §16.14.33.6 requires isUnique=false on the native Pin.
const pin = parameter
  .omit({ direction: true, isStream: true, isException: true, effect: true, default: true })
  .extend({
    isControl: z.boolean().optional(),
    isControlType: z.boolean().optional(),
  });
const action = z.strictObject({
  ...named,
  kind: z.literal('opaque-action'),
  body: z.array(z.string().max(8000)).max(10000).optional(),
  languages: z.array(z.string().max(8000)).max(10000).optional(),
  inputs: z.array(pin).max(10000).optional(),
  outputs: z.array(pin).max(10000).optional(),
});
const control = z.strictObject({
  ...named,
  kind: z.enum([
    'initial',
    'activity-final',
    'flow-final',
    'decision',
    'merge',
    'fork',
    'join',
  ]),
  decisionInputFlow: authoringReferenceSchema.optional(),
});
const object = z.strictObject({
  ...named,
  kind: z.enum(['central-buffer', 'activity-parameter']),
  type: authoringReferenceSchema.optional(),
  isControlType: z.boolean().optional(),
  parameter: authoringReferenceSchema.optional(),
});
const nodeSchema = z.union([action, control, object]);
const flow = z.strictObject({
  ...named,
  kind: z.enum(['control-flow', 'object-flow']),
  sourceNode: authoringReferenceSchema,
  targetNode: authoringReferenceSchema,
  guard: z.union([authoringLiteralSchema, opaque]).optional(),
});
const partition = z.strictObject({
  ...named,
  nodes: z.array(authoringReferenceSchema).max(10000).optional(),
  edges: z.array(authoringReferenceSchema).max(10000).optional(),
});
const activity = z.strictObject({
  ...named,
  kind: z.literal('activity'),
  parameters: z.array(parameter).max(10000).optional(),
  nodes: z.array(z.unknown()).max(10000),
  flows: z.array(flow).max(10000),
  partitions: z.array(partition).max(10000).optional(),
});
const kinds = {
  'opaque-action': 'OpaqueAction',
  initial: 'InitialNode',
  'activity-final': 'ActivityFinalNode',
  'flow-final': 'FlowFinalNode',
  decision: 'DecisionNode',
  merge: 'MergeNode',
  fork: 'ForkNode',
  join: 'JoinNode',
  'central-buffer': 'CentralBufferNode',
  'activity-parameter': 'ActivityParameterNode',
} as const;
const excluded = new Set([
  'structured-activity-node',
  'expansion-region',
  'call-behavior-action',
  'call-operation-action',
  'accept-event-action',
  'send-signal-action',
  'value-specification-action',
]);

/**
 * Preserve the native Activity owner and the edge's source and target
 * roles from UML 2.5.1 §§15.2.3.2–4. An OpaqueAction owns its Pins
 * through inputValue and outputValue as described in §§16.2.3.2–4.
 */
export function authorNativeActivity(
  c: NativeAuthoringContext,
  input: unknown,
  owner: AuthoringNode,
  scope: readonly string[],
  path: string,
): void {
  const s = c.parse(activity, input, path);
  const a = c.declare(scope, s.alias, 'Activity', path, s.source);
  const full = [...scope, s.alias];
  c.scalar(a, s, ['name']);
  c.attach(owner, 'packagedElement', a);
  for (const [i, p] of (s.parameters ?? []).entries())
    authorTypedMember(c, a, full, p, 'Parameter', 'ownedParameter', path + '/parameters/' + i);
  for (const [i, raw] of s.nodes.entries()) {
    const at = path + '/nodes/' + i;
    const kind = raw && typeof raw === 'object' ? (raw as { kind?: unknown }).kind : undefined;
    if (typeof kind === 'string' && excluded.has(kind))
      c.fail(
        'unsupported-capability',
        'native-authoring-activity-kind',
        at + '/kind',
        'This specialized/structured Activity family is outside the frozen static builder subset.',
      );
    if (kind === 'input-pin' || kind === 'output-pin')
      c.fail(
        'invalid-model',
        'native-authoring-pin-owner',
        at + '/kind',
        'Pins must be declared in an OpaqueAction inputs/outputs array.',
      );
    const n = c.parse(nodeSchema, raw, at);
    let node: AuthoringNode;
    if (n.kind === 'central-buffer' || n.kind === 'activity-parameter') {
      node = authorTypedMember(c, a, full, n, kinds[n.kind], 'node', at).node;
      c.scalar(node, n, ['isControlType']);
      if (n.parameter !== undefined) {
        if (n.kind !== 'activity-parameter')
          c.fail(
            'invalid-model',
            'native-authoring-activity-parameter-role',
            at + '/parameter',
            'Only an ActivityParameterNode selects a Parameter.',
          );
        c.pending.push(() => {
          node.properties.parameter = [
            c.ref(
              c.resolve(n.parameter!, full, at + '/parameter', 'Parameter', n.source).element,
            ),
          ];
        });
      }
    } else {
      node = c.declare(full, n.alias, kinds[n.kind], at, n.source);
      c.scalar(node, n, ['name']);
      c.attach(a, 'node', node);
    }
    if (n.kind === 'opaque-action') {
      if (n.body !== undefined) node.properties.body = [...n.body];
      if (n.languages !== undefined) node.properties.language = [...n.languages];
      for (const [field, values] of [
        ['inputValue', n.inputs],
        ['outputValue', n.outputs],
      ] as const)
        for (const [j, p] of (values ?? []).entries()) {
          const child = authorTypedMember(
            c,
            node,
            [...full, n.alias],
            p,
            field === 'inputValue' ? 'InputPin' : 'OutputPin',
            field,
            at + (field === 'inputValue' ? '/inputs/' : '/outputs/') + j,
          ).node;
          c.scalar(child, p, ['isControl', 'isControlType']);
        }
    } else if ('decisionInputFlow' in n && n.decisionInputFlow !== undefined) {
      if (n.kind !== 'decision')
        c.fail(
          'invalid-model',
          'native-authoring-decision-input-role',
          at + '/decisionInputFlow',
          'Only a DecisionNode selects a decisionInputFlow.',
        );
      c.pending.push(() => {
        node.properties.decisionInputFlow = [
          c.ref(
            c.resolve(
              n.decisionInputFlow!,
              full,
              at + '/decisionInputFlow',
              'ObjectFlow',
              n.source,
            ).element,
          ),
        ];
      });
    }
  }
  for (const [i, f] of s.flows.entries()) {
    const at = path + '/flows/' + i;
    const edge = c.declare(
      full,
      f.alias,
      f.kind === 'control-flow' ? 'ControlFlow' : 'ObjectFlow',
      at,
      f.source,
    );
    c.scalar(edge, f, ['name']);
    c.attach(a, 'edge', edge);
    c.pending.push(() => {
      edge.properties.source = [
        c.ref(
          c.resolve(f.sourceNode, full, at + '/sourceNode', 'ActivityNode', f.source).element,
        ),
      ];
      edge.properties.target = [
        c.ref(
          c.resolve(f.targetNode, full, at + '/targetNode', 'ActivityNode', f.source).element,
        ),
      ];
    });
    if (f.guard) {
      const g = f.guard;
      let value: AuthoringNode;
      if (g.kind === 'Opaque') {
        value = c.node(
          edge.id + '_guard',
          'OpaqueExpression',
          at + '/guard',
          g.source ?? f.source,
          'guard',
        );
        value.properties.body = [...g.body];
        if (g.languages !== undefined) value.properties.language = [...g.languages];
        if (g.type !== undefined)
          c.pending.push(() => {
            value.properties.type = [
              c.ref(
                c.resolve(g.type!, full, at + '/guard/type', 'Type', g.source ?? f.source)
                  .element,
              ),
            ];
          });
      } else
        value = authorNativeLiteralValue(
          c,
          g,
          full,
          edge.id + '_guard',
          at + '/guard',
          f.source,
          'guard',
        );
      c.attach(edge, 'guard', value);
    }
  }
  for (const [i, p] of (s.partitions ?? []).entries()) {
    const at = path + '/partitions/' + i;
    const group = c.declare(full, p.alias, 'ActivityPartition', at, p.source);
    c.scalar(group, p, ['name']);
    c.attach(a, 'group', group);
    authorMemberReferences(
      c,
      group,
      'node',
      p.nodes,
      full,
      at + '/nodes',
      'ActivityNode',
      p.source,
    );
    authorMemberReferences(
      c,
      group,
      'edge',
      p.edges,
      full,
      at + '/edges',
      'ActivityEdge',
      p.source,
    );
  }
}
