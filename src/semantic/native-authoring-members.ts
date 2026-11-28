import { z } from 'zod';
import { semanticAtomSchema } from './resources.js';
import {
  NativeAuthoringContext,
  authoringAliasSchema,
  authoringReferenceSchema,
  authoringSourceSchema,
  type AuthoringNode,
} from './native-authoring-context.js';
import type {
  NativeAuthoringReference,
  NativeAuthoringSource,
} from './native-authoring-types.js';
import { authoringTemplateSchema, authorNativeClassifierTemplate } from './native-authoring-templates.js';

export const named = {
  alias: authoringAliasSchema,
  name: z.string().max(8000).optional(),
  source: authoringSourceSchema.optional(),
};
export const visibility = z.enum(['public', 'private', 'protected', 'package']).optional();
const bound = z.union([
  z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  z.string().regex(/^(?:\d+|\*)$/),
]);
const literalBase = {
  type: authoringReferenceSchema.optional(),
  source: authoringSourceSchema.optional(),
};
const literal = z.discriminatedUnion('kind', [
  z.strictObject({ ...literalBase, kind: z.literal('String'), value: z.string() }),
  z.strictObject({ ...literalBase, kind: z.literal('Boolean'), value: z.boolean() }),
  z.strictObject({
    ...literalBase,
    kind: z.literal('Integer'),
    value: z
      .string()
      .refine(
        (v) => semanticAtomSchema.safeParse({ integer: v }).success,
        'Use an exact integer string.',
      ),
  }),
  z.strictObject({
    ...literalBase,
    kind: z.literal('Real'),
    value: z
      .string()
      .refine(
        (v) => semanticAtomSchema.safeParse({ real: v }).success,
        'Use an exact finite decimal string.',
      ),
  }),
  z.strictObject({
    ...literalBase,
    kind: z.literal('UnlimitedNatural'),
    value: z.string().regex(/^(?:\d+|\*)$/),
  }),
  z.strictObject({ ...literalBase, kind: z.literal('Null') }),
  z.strictObject({
    ...literalBase,
    kind: z.literal('Enumeration'),
    literal: authoringReferenceSchema,
  }),
]);
export const authoringLiteralSchema = literal;
const typed = {
  ...named,
  type: authoringReferenceSchema.optional(),
  lower: bound.optional(),
  upper: bound.optional(),
  isOrdered: z.boolean().optional(),
  isUnique: z.boolean().optional(),
  default: literal.optional(),
};
export const attributeFields = {
  ...typed,
  visibility,
  isStatic: z.boolean().optional(),
  isReadOnly: z.boolean().optional(),
  isDerived: z.boolean().optional(),
  isDerivedUnion: z.boolean().optional(),
  isLeaf: z.boolean().optional(),
  subsets: z.array(authoringReferenceSchema).max(10000).optional(),
  redefines: z.array(authoringReferenceSchema).max(10000).optional(),
};
export const attribute = z.strictObject(attributeFields);
export const parameter = z.strictObject({
  ...typed,
  direction: z.enum(['in', 'out', 'inout', 'return']).optional(),
  isStream: z.boolean().optional(),
  isException: z.boolean().optional(),
  effect: z.enum(['create', 'read', 'update', 'delete']).optional(),
});
export const operation = z.strictObject({
  ...named,
  visibility,
  isStatic: z.boolean().optional(),
  isAbstract: z.boolean().optional(),
  isQuery: z.boolean().optional(),
  isLeaf: z.boolean().optional(),
  redefines: z.array(authoringReferenceSchema).max(10000).optional(),
  parameters: z.array(parameter).max(10000).optional(),
});
const namedLiteral = z.strictObject(named);
export const classifier = z.strictObject({
  ...named,
  kind: z.enum(['class', 'interface', 'datatype', 'primitive-type', 'enumeration']),
  visibility,
  isAbstract: z.boolean().optional(),
  isLeaf: z.boolean().optional(),
  isFinalSpecialization: z.boolean().optional(),
  attributes: z.array(attribute).max(10000).optional(),
  operations: z.array(operation).max(10000).optional(),
  literals: z.array(namedLiteral).max(10000).optional(),
  template: authoringTemplateSchema.optional(),
});
export const scalarKeys = [
  'name',
  'visibility',
  'isStatic',
  'isReadOnly',
  'isDerived',
  'isDerivedUnion',
  'isOrdered',
  'isUnique',
  'direction',
  'isStream',
  'isException',
  'effect',
  'isAbstract',
  'isLeaf',
  'isFinalSpecialization',
  'isQuery',
  'aggregation',
] as const;
type Typed = z.infer<typeof attribute> | z.infer<typeof parameter>;
function typeReference(
  c: NativeAuthoringContext,
  n: AuthoringNode,
  value: NativeAuthoringReference | undefined,
  scope: readonly string[],
  path: string,
  source?: NativeAuthoringSource,
) {
  if (value !== undefined)
    c.pending.push(() => {
      n.properties.type = [c.ref(c.resolve(value, scope, path, 'Type', source).element)];
    });
}
// UML 2.5.1 §7.5.3.2 stores literal multiplicities through the
// lowerValue and upperValue roles of a MultiplicityElement.
function bounds(c: NativeAuthoringContext, n: AuthoringNode, s: Typed, path: string) {
  if (
    s.lower === '*' ||
    (s.lower !== undefined &&
      s.upper !== undefined &&
      s.upper !== '*' &&
      BigInt(s.lower) > BigInt(s.upper))
  )
    c.fail(
      'invalid-model',
      'native-authoring-multiplicity',
      path,
      'Use a finite lower bound no greater than the upper bound.',
      s.source,
    );
  for (const [field, value] of [
    ['lower', s.lower],
    ['upper', s.upper],
  ] as const) {
    if (value === undefined) continue;
    const b = c.node(
      n.id + '_' + field,
      field === 'lower' ? 'LiteralInteger' : 'LiteralUnlimitedNatural',
      path + '/' + field,
      s.source,
      field,
    );
    b.properties.value = [
      value === '*' ? { unlimited: '*' } : { integer: BigInt(value).toString() },
    ];
    c.attach(n, field + 'Value', b);
  }
}
export function authorTypedMember(
  c: NativeAuthoringContext,
  owner: AuthoringNode | undefined,
  scope: readonly string[],
  s: Typed,
  metaclass: string,
  ownerField: string | undefined,
  path: string,
) {
  const n = c.declare(scope, s.alias, metaclass, path, s.source),
    full = [...scope, s.alias];
  c.scalar(n, s, scalarKeys);
  if (owner && ownerField) c.attach(owner, ownerField, n);
  typeReference(c, n, s.type, scope, path + '/type', s.source);
  bounds(c, n, s, path);
  if ('subsets' in s)
    authorMemberReferences(
      c,
      n,
      'subsettedProperty',
      s.subsets,
      scope,
      path + '/subsets',
      'Property',
      s.source,
    );
  if ('redefines' in s)
    authorMemberReferences(
      c,
      n,
      'redefinedProperty',
      s.redefines,
      scope,
      path + '/redefines',
      'Property',
      s.source,
    );
  if (s.default) {
    const value = authorNativeLiteralValue(
      c,
      s.default,
      scope,
      n.id + '_default',
      path + '/default',
      s.source,
      'default',
    );
    c.attach(n, 'defaultValue', value);
  }
  return { node: n, scope: full };
}
export function authorNativeLiteralValue(
  c: NativeAuthoringContext,
  value: z.infer<typeof literal>,
  scope: readonly string[],
  id: string,
  path: string,
  source?: NativeAuthoringSource,
  role = 'value',
  declaredNode?: AuthoringNode,
) {
  const v = value;
  const b =
    declaredNode ??
    c.node(
      id,
      v.kind === 'Enumeration' ? 'InstanceValue' : 'Literal' + v.kind,
      path,
      v.source ?? source,
      role,
    );
  if (v.kind === 'String' || v.kind === 'Boolean') b.properties.value = [v.value];
  else if (v.kind === 'Integer') b.properties.value = [{ integer: v.value }];
  else if (v.kind === 'Real') b.properties.value = [{ real: v.value }];
  else if (v.kind === 'UnlimitedNatural')
    b.properties.value = [
      v.value === '*' ? { unlimited: '*' } : { integer: BigInt(v.value).toString() },
    ];
  else if (v.kind === 'Enumeration')
    c.pending.push(() => {
      b.properties.instance = [
        c.ref(
          c.resolve(
            v.literal,
            scope,
            path + '/literal',
            'EnumerationLiteral',
            v.source ?? source,
          ).element,
        ),
      ];
    });
  typeReference(c, b, v.type, scope, path + '/type', v.source ?? source);
  return b;
}
export function authorMemberReferences(
  c: NativeAuthoringContext,
  n: AuthoringNode,
  field: string,
  refs: readonly NativeAuthoringReference[] | undefined,
  scope: readonly string[],
  path: string,
  kind: string,
  source?: NativeAuthoringSource,
) {
  if (refs === undefined) return;
  c.pending.push(() => {
    const seen = new Set<string>();
    n.properties[field] = refs.map((ref, i) => {
      const target = c.resolve(ref, scope, path + '/' + i, kind, source).element,
        key = JSON.stringify([target.resource, target.ref]);
      if (seen.has(key))
        c.fail(
          'invalid-model',
          'native-authoring-target-duplicate',
          path + '/' + i,
          'An explicit target identity is repeated.',
          source,
        );
      seen.add(key);
      return c.ref(target);
    });
  });
}
export function authorClassifierMembers(
  c: NativeAuthoringContext,
  n: AuthoringNode,
  scope: readonly string[],
  s: {
    kind: string;
    attributes?: readonly z.infer<typeof attribute>[];
    operations?: readonly z.infer<typeof operation>[];
    literals?: readonly z.infer<typeof namedLiteral>[];
    template?: z.infer<typeof authoringTemplateSchema>;
    source?: NativeAuthoringSource;
  },
  p: string,
) {
  for (const [j, a] of (s.attributes ?? []).entries())
    authorTypedMember(c, n, scope, a, 'Property', 'ownedAttribute', p + '/attributes/' + j);
  for (const [j, o] of (s.operations ?? []).entries()) {
    const path = p + '/operations/' + j,
      op = c.declare(scope, o.alias, 'Operation', path, o.source);
    c.scalar(op, o, scalarKeys);
    c.attach(n, 'ownedOperation', op);
    authorMemberReferences(
      c,
      op,
      'redefinedOperation',
      o.redefines,
      scope,
      path + '/redefines',
      'Operation',
      o.source,
    );
    for (const [k, a] of (o.parameters ?? []).entries())
      authorTypedMember(
        c,
        op,
        [...scope, o.alias],
        a,
        'Parameter',
        'ownedParameter',
        path + '/parameters/' + k,
      );
  }
  if (s.literals && s.kind !== 'enumeration')
    c.fail(
      'invalid-model',
      'native-authoring-enum-owner',
      p + '/literals',
      'Enumeration literals need an actual Enumeration declaration.',
      s.source,
    );
  for (const [j, l] of (s.literals ?? []).entries()) {
    const v = c.declare(scope, l.alias, 'EnumerationLiteral', p + '/literals/' + j, l.source);
    c.scalar(v, l, ['name']);
    c.attach(n, 'ownedLiteral', v);
  }
  authorNativeClassifierTemplate(c, n, scope, s.template, p + '/template');
}
