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
const opaque = z.strictObject({
  kind: z.literal('Opaque'),
  body: z.array(z.string().max(8000)).max(10000),
  languages: z.array(z.string().max(8000)).max(10000).optional(),
  type: authoringReferenceSchema.optional(),
  source: named.source,
});
export const authoringInteractionValue = z.strictObject({
  ...named,
  value: z.union([authoringLiteralSchema, opaque]),
});
export function authorNativeInteractionValue(
  c: NativeAuthoringContext,
  input: z.infer<typeof authoringInteractionValue>,
  owner: AuthoringNode,
  scope: readonly string[],
  role: string,
  path: string,
) {
  const v = input.value,
    source = v.source ?? input.source,
    n = c.declare(
      scope,
      input.alias,
      v.kind === 'Opaque'
        ? 'OpaqueExpression'
        : v.kind === 'Enumeration'
          ? 'InstanceValue'
          : 'Literal' + v.kind,
      path,
      source,
    );
  c.scalar(n, input, ['name']);
  if (v.kind === 'Opaque') {
    n.properties.body = [...v.body];
    if (v.languages !== undefined) n.properties.language = [...v.languages];
    if (v.type !== undefined)
      c.pending.push(() => {
        n.properties.type = [
          c.ref(c.resolve(v.type!, scope, path + '/value/type', 'Type', source).element),
        ];
      });
  } else authorNativeLiteralValue(c, v, scope, n.id, path + '/value', source, role, n);
  c.attach(owner, role, n);
  return n;
}
