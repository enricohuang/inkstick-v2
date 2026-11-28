import { z } from 'zod';
import {
  NativeAuthoringContext,
  authoringReferenceSchema,
  type AuthoringNode,
} from './native-authoring-context.js';
import {
  named,
  attributeFields,
  classifier,
  scalarKeys,
  authorTypedMember,
  authorClassifierMembers,
} from './native-authoring-members.js';
const qualifier = z.strictObject(attributeFields);
const end = z.strictObject({
  ...attributeFields,
  type: authoringReferenceSchema,
  owner: authoringReferenceSchema.optional(),
  navigable: z.boolean().optional(),
  aggregation: z.enum(['none', 'shared', 'composite']).optional(),
  qualifiers: z.array(qualifier).max(256).optional(),
});
const ends = z.array(end).min(2).max(256);
const association = z.strictObject({ ...named, kind: z.literal('association'), ends });
const associationClass = z.strictObject({
  ...classifier.shape,
  kind: z.literal('association-class'),
  ends,
});
/**
 * Author native Association end Properties and AssociationClass members.
 * UML 2.5.1 §§11.5.3.1 and 11.5.3.2 define their roles.
 */
export function authorNativeAssociation(
  c: NativeAuthoringContext,
  input: unknown,
  owner: AuthoringNode,
  scope: readonly string[],
  path: string,
  kind: 'association' | 'association-class',
) {
  const s =
    kind === 'association'
      ? c.parse(association, input, path)
      : c.parse(associationClass, input, path);
  if (s.kind === 'association-class' && s.ends.length !== 2)
    c.fail(
      'unsupported-capability',
      'native-authoring-associationclass-arity',
      path + '/ends',
      'The finite AssociationClass authoring subset requires exactly two native ends.',
      s.source,
    );
  const n = c.declare(
      scope,
      s.alias,
      s.kind === 'association' ? 'Association' : 'AssociationClass',
      path,
      s.source,
    ),
    full = [...scope, s.alias];
  c.scalar(n, s, scalarKeys);
  c.attach(owner, 'packagedElement', n);
  if (s.kind === 'association-class') authorClassifierMembers(c, n, full, s, path);
  for (const [i, e] of s.ends.entries()) {
    const p = path + '/ends/' + i;
    if (e.owner !== undefined && e.navigable === false)
      c.fail(
        'invalid-model',
        'native-authoring-navigation-owner',
        p + '/navigable',
        'A classifier-owned native end is inherently navigable;omit navigable or select true.',
        e.source,
      );
    const { node: v } = authorTypedMember(
      c,
      e.owner === undefined ? n : undefined,
      full,
      e,
      'Property',
      e.owner === undefined ? 'ownedEnd' : undefined,
      p,
    );
    c.attach(n, 'memberEnd', v);
    v.properties.association = [{ ref: n.id }];
    // A classifier-owned end is also a memberEnd. Defer ownership so
    // its classifier can be declared later in the same resource.
    if (e.owner !== undefined)
      c.pending.push(() => {
        const target = c.resolve(e.owner!, scope, p + '/owner', 'Classifier', e.source);
        c.attach(c.authored(target, p + '/owner'), 'ownedAttribute', v);
      });
    else if (e.navigable) c.attach(n, 'navigableOwnedEnd', v);
    for (const [j, q] of (e.qualifiers ?? []).entries())
      authorTypedMember(
        c,
        v,
        [...full, e.alias],
        q,
        'Property',
        'qualifier',
        p + '/qualifiers/' + j,
      );
  }
}
