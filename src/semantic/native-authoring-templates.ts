import { z } from 'zod';
import {
  NativeAuthoringContext,
  authoringAliasSchema,
  authoringReferenceSchema,
  authoringSourceSchema,
  type AuthoringNode,
} from './native-authoring-context.js';
import {
  authoringLiteralSchema,
  authorNativeLiteralValue,
} from './native-authoring-members.js';

const identified = { alias: authoringAliasSchema, source: authoringSourceSchema.optional() };
const parametered = z.strictObject({
  ...identified,
  kind: z.enum(['class', 'interface', 'datatype', 'primitive-type', 'enumeration']),
  name: z.string().max(8000).optional(),
  isAbstract: z.boolean().optional(),
});
const formal = z.strictObject({
  ...identified,
  element: parametered,
  allowSubstitutable: z.boolean().optional(),
  constrainingClassifiers: z.array(authoringReferenceSchema).max(256).optional(),
  default: authoringReferenceSchema.optional(),
});
const typedLiteral = z.lazy(() =>
  authoringLiteralSchema.and(
    z.object({
      kind: z.enum(['String', 'Boolean', 'Integer', 'Real', 'UnlimitedNatural', 'Null']),
      type: authoringReferenceSchema,
    }),
  ),
);
const valueFormal = z.strictObject({
  ...identified,
  kind: z.literal('value'),
  element: z.strictObject({
    ...identified,
    name: z.string().max(8000).optional(),
    literal: typedLiteral,
  }),
  default: typedLiteral.optional(),
});
export const authoringTemplateSchema = z.strictObject({
  ...identified,
  parameters: z.array(z.union([formal, valueFormal])).max(256),
  extendedSignatures: z.array(authoringReferenceSchema).max(256).optional(),
  parameterOrder: z.array(authoringReferenceSchema).max(256).optional(),
});
const bindingSchema = z.strictObject({
  ...identified,
  kind: z.literal('template-binding'),
  bound: authoringReferenceSchema,
  signature: authoringReferenceSchema,
  substitutions: z
    .array(
      z.strictObject({
        ...identified,
        formal: authoringReferenceSchema,
        actual: authoringReferenceSchema,
      }),
    )
    .max(256)
    .optional(),
});

function references(
  c: NativeAuthoringContext,
  node: AuthoringNode,
  field: string,
  values: readonly z.infer<typeof authoringReferenceSchema>[] | undefined,
  scope: readonly string[],
  path: string,
  kind: string,
  singular = false,
) {
  if (values === undefined) return;
  const source = c.origins.find((origin) => origin.element.ref === node.id)?.source;
  c.pending.push(() => {
    const seen = new Set<string>();
    node.properties[field] = values.map((value, i) => {
      const target = c.resolve(
        value,
        scope,
        singular ? path : path + '/' + i,
        kind,
        source,
      ).element;
      const key = JSON.stringify([target.resource, target.ref]);
      if (seen.has(key))
        c.fail(
          'invalid-model',
          'native-authoring-target-duplicate',
          path + '/' + i,
          'An explicit template target identity is repeated.',
        );
      seen.add(key);
      return c.ref(target);
    });
  });
}

/**
 * A formal and its parametered Element have separate native identities.
 * See UML 2.5.1 §§7.3.3.2 and 7.8.17.
 */
export function authorNativeClassifierTemplate(
  c: NativeAuthoringContext,
  owner: AuthoringNode,
  scope: readonly string[],
  specification: z.infer<typeof authoringTemplateSchema> | undefined,
  path: string,
): void {
  if (!specification) return;
  const s = specification;
  const signature = c.declare(scope, s.alias, 'RedefinableTemplateSignature', path, s.source);
  const full = [...scope, s.alias];
  c.attach(owner, 'ownedTemplateSignature', signature);
  references(
    c,
    signature,
    'extendedSignature',
    s.extendedSignatures,
    scope,
    path + '/extendedSignatures',
    'RedefinableTemplateSignature',
  );
  references(
    c,
    signature,
    'parameter',
    s.parameterOrder,
    full,
    path + '/parameterOrder',
    'TemplateParameter',
  );
  for (const [i, p] of s.parameters.entries()) {
    const at = path + '/parameters/' + i;
    const parameter = c.declare(
      full,
      p.alias,
      'kind' in p ? 'TemplateParameter' : 'ClassifierTemplateParameter',
      at,
      p.source,
    );
    c.attach(signature, 'ownedParameter', parameter);
    if ('kind' in p) {
      const { literal } = p.element;
      const element = c.declare(
        [...full, p.alias],
        p.element.alias,
        'Literal' + literal.kind,
        at + '/element',
        p.element.source,
      );
      c.scalar(element, p.element, ['name']);
      authorNativeLiteralValue(
        c,
        literal,
        scope,
        element.id,
        at + '/element/literal',
        p.element.source,
        'value',
        element,
      );
      c.attach(parameter, 'ownedParameteredElement', element);
      // The scalar default owns its own typed ValueSpecification.
      // UML 2.5.1 §7.8.17 distinguishes ownedDefault from parameteredElement.
      if (p.default) {
        const value = authorNativeLiteralValue(
          c,
          p.default,
          scope,
          parameter.id + '_default',
          at + '/default',
          p.source,
          'default',
        );
        c.attach(parameter, 'ownedDefault', value);
      }
      continue;
    }
    c.scalar(parameter, p, ['allowSubstitutable']);
    const metaclass = {
      class: 'Class',
      interface: 'Interface',
      datatype: 'DataType',
      'primitive-type': 'PrimitiveType',
      enumeration: 'Enumeration',
    }[p.element.kind];
    const element = c.declare(
      [...full, p.alias],
      p.element.alias,
      metaclass,
      at + '/element',
      p.element.source,
    );
    c.scalar(element, p.element, ['name', 'isAbstract']);
    c.attach(parameter, 'ownedParameteredElement', element);
    references(
      c,
      parameter,
      'constrainingClassifier',
      p.constrainingClassifiers,
      scope,
      at + '/constrainingClassifiers',
      'Classifier',
    );
    if (p.default !== undefined)
      references(
        c,
        parameter,
        'default',
        [p.default],
        scope,
        at + '/default',
        'Classifier',
        true,
      );
  }
}

// UML 2.5.1 §7.3.3.3 binds the declared formal to its actual Element.
export function authorNativeTemplateBinding(
  c: NativeAuthoringContext,
  input: unknown,
  scope: readonly string[],
  path: string,
): void {
  const s = c.parse(bindingSchema, input, path);
  const binding = c.declare(scope, s.alias, 'TemplateBinding', path, s.source);
  c.pending.push(() => {
    const owner = c.resolve(s.bound, scope, path + '/bound', 'Classifier', s.source);
    c.attach(c.authored(owner, path + '/bound'), 'templateBinding', binding);
  });
  references(
    c,
    binding,
    'signature',
    [s.signature],
    scope,
    path + '/signature',
    'TemplateSignature',
    true,
  );
  for (const [i, p] of (s.substitutions ?? []).entries()) {
    const at = path + '/substitutions/' + i;
    const substitution = c.declare(
      [...scope, s.alias],
      p.alias,
      'TemplateParameterSubstitution',
      at,
      p.source,
    );
    c.attach(binding, 'parameterSubstitution', substitution);
    references(
      c,
      substitution,
      'formal',
      [p.formal],
      scope,
      at + '/formal',
      'TemplateParameter',
      true,
    );
    references(
      c,
      substitution,
      'actual',
      [p.actual],
      scope,
      at + '/actual',
      'ParameterableElement',
      true,
    );
  }
}
