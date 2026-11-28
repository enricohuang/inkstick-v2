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
import { authorNativeInteractionFragments } from './native-authoring-interaction-fragments.js';
import { nativeMessageSorts } from './native-interaction.js';
const lifeline = z.strictObject({
  ...named,
  represents: authoringReferenceSchema.optional(),
  selector: authoringInteractionValue.optional(),
});
const message = z.strictObject({
  ...named,
  messageSort: z.enum(nativeMessageSorts).optional(),
  send: authoringReferenceSchema.optional(),
  receive: authoringReferenceSchema.optional(),
  signature: authoringReferenceSchema.optional(),
  arguments: z.array(authoringInteractionValue).max(10000).optional(),
});
const ordering = z.strictObject({
  ...named,
  before: authoringReferenceSchema,
  after: authoringReferenceSchema,
});
const interaction = z.strictObject({
  ...named,
  kind: z.literal('interaction'),
  lifelines: z.array(lifeline).max(10000),
  fragments: z.array(z.unknown()).max(10000),
  messages: z.array(message).max(10000),
  orderings: z.array(ordering).max(10000).optional(),
});
/**
 * UML 2.5.1 §§17.12.10, 17.12.17 and 17.12.18 model ordering,
 * lifelines and Message roles separately. The view can choose a
 * horizontal lifeline order while the native scope retains these facts.
 */
export function authorNativeInteraction(
  c: NativeAuthoringContext,
  input: unknown,
  owner: AuthoringNode,
  scope: readonly string[],
  path: string,
) {
  const s = c.parse(interaction, input, path),
    n = c.declare(scope, s.alias, 'Interaction', path, s.source),
    full = [...scope, s.alias];
  c.scalar(n, s, ['name']);
  c.attach(owner, 'packagedElement', n);
  for (const [i, l] of s.lifelines.entries()) {
    const at = path + '/lifelines/' + i,
      life = c.declare(full, l.alias, 'Lifeline', at, l.source);
    c.scalar(life, l, ['name']);
    c.attach(n, 'lifeline', life);
    if (l.represents !== undefined)
      c.pending.push(() => {
        life.properties.represents = [
          c.ref(
            c.resolve(l.represents!, full, at + '/represents', 'Property', l.source).element,
          ),
        ];
      });
    if (l.selector)
      authorNativeInteractionValue(
        c,
        l.selector,
        life,
        [...full, l.alias],
        'selector',
        at + '/selector',
      );
  }
  authorNativeInteractionFragments(c, s.fragments, n, full, path + '/fragments');
  for (const [i, m] of s.messages.entries()) {
    const at = path + '/messages/' + i,
      msg = c.declare(full, m.alias, 'Message', at, m.source),
      ms = [...full, m.alias];
    c.scalar(msg, m, ['name', 'messageSort']);
    c.attach(n, 'message', msg);
    for (const [field, value] of [
      ['sendEvent', m.send],
      ['receiveEvent', m.receive],
      ['signature', m.signature],
    ] as const)
      if (value !== undefined)
        c.pending.push(() => {
          msg.properties[field] = [
            c.ref(
              c.resolve(
                value,
                full,
                at +
                  '/' +
                  (field === 'sendEvent'
                    ? 'send'
                    : field === 'receiveEvent'
                      ? 'receive'
                      : 'signature'),
                field === 'signature' ? 'NamedElement' : 'MessageEnd',
                m.source,
              ).element,
            ),
          ];
        });
    for (const [j, a] of (m.arguments ?? []).entries())
      authorNativeInteractionValue(c, a, msg, ms, 'argument', at + '/arguments/' + j);
  }
  for (const [i, o] of (s.orderings ?? []).entries()) {
    const at = path + '/orderings/' + i,
      order = c.declare(full, o.alias, 'GeneralOrdering', at, o.source);
    c.scalar(order, o, ['name']);
    c.attach(n, 'generalOrdering', order);
    c.pending.push(() => {
      for (const field of ['before', 'after'] as const)
        order.properties[field] = [
          c.ref(
            c.resolve(o[field], full, at + '/' + field, 'OccurrenceSpecification', o.source)
              .element,
          ),
        ];
    });
  }
}
