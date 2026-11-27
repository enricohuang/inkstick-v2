import { z } from 'zod';
import { nativeWorkConsumer } from './native-work.js';
import { immutableData } from './immutable.js';
import {
  readSemanticJson,
  semanticResourceUriSchema,
  SemanticDataError,
  type SemanticDiagnostic,
} from './resources.js';
import type { NativeOclScalar, NativeOclCollectionKind } from './ocl-values.js';
// Inkstick's JSON transport represents selected OCL 2.3.1 expression forms.
// The concrete grammar is described in formal/12-01-01 §9.4.
export type NativeOclExpressionNode =
  | { readonly kind: 'literal'; readonly value: NativeOclScalar }
  | { readonly kind: 'self' }
  | { readonly kind: 'variable'; readonly name: string }
  | { readonly kind: 'property'; readonly source: NativeOclExpressionNode; readonly property: string }
  | {
      readonly kind: 'call';
      readonly operation: string;
      readonly source: NativeOclExpressionNode;
      readonly arguments: readonly NativeOclExpressionNode[];
      readonly navigation: 'dot' | 'arrow';
    }
  | {
      readonly kind: 'if';
      readonly condition: NativeOclExpressionNode;
      readonly then: NativeOclExpressionNode;
      readonly else: NativeOclExpressionNode;
    }
  | {
      readonly kind: 'let';
      readonly name: string;
      readonly value: NativeOclExpressionNode;
      readonly in: NativeOclExpressionNode;
    }
  | {
      readonly kind: 'collection';
      readonly collectionKind: NativeOclCollectionKind;
      readonly items: readonly NativeOclExpressionNode[];
    }
  | {
      readonly kind: 'iterator';
      readonly operation: string;
      readonly source: NativeOclExpressionNode;
      readonly variable: string;
      readonly body: NativeOclExpressionNode;
    };
export interface NativeOclExpressionDocument {
  readonly format: 'inkstick.ocl-expression';
  readonly version: 1;
  readonly oclVersion: '2.3.1';
  readonly expression: NativeOclExpressionNode;
}
const type = z
  .object({ kind: z.literal('type'), domain: z.enum(['metamodel', 'ocl']), name: z.string().min(1) })
  .strict();
const scalar = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('boolean'), value: z.boolean() }).strict(),
  z
    .object({
      kind: z.literal('integer'),
      value: z
        .string()
        .regex(/^[+-]?\d+$/)
        .transform((v) => BigInt(v).toString()),
    })
    .strict(),
  z.object({ kind: z.literal('string'), value: z.string() }).strict(),
  z.object({ kind: z.literal('enumeration'), type: z.string().min(1), literal: z.string().min(1) }).strict(),
  type,
  z
    .object({
      kind: z.literal('element'),
      identity: z.object({ resource: semanticResourceUriSchema, ref: z.string().min(1) }).strict(),
      view: type.optional(),
    })
    .strict(),
  z.object({ kind: z.literal('null') }).strict(),
  z.object({ kind: z.literal('invalid'), reason: z.string() }).strict(),
]);
const node: z.ZodType<NativeOclExpressionNode> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('literal'), value: scalar }).strict(),
    z.object({ kind: z.literal('self') }).strict(),
    z.object({ kind: z.literal('variable'), name: z.string().min(1) }).strict(),
    z.object({ kind: z.literal('property'), source: node, property: z.string().min(1) }).strict(),
    z
      .object({
        kind: z.literal('call'),
        operation: z.string().min(1),
        source: node,
        arguments: z.array(node),
        navigation: z.enum(['dot', 'arrow']),
      })
      .strict(),
    z.object({ kind: z.literal('if'), condition: node, then: node, else: node }).strict(),
    z.object({ kind: z.literal('let'), name: z.string().min(1), value: node, in: node }).strict(),
    z
      .object({
        kind: z.literal('collection'),
        collectionKind: z.enum(['Set', 'OrderedSet', 'Sequence', 'Bag']),
        items: z.array(node),
      })
      .strict(),
    z
      .object({
        kind: z.literal('iterator'),
        operation: z.string().min(1),
        source: node,
        variable: z.string().min(1),
        body: node,
      })
      .strict(),
  ]),
);
const document = z
  .object({
    format: z.literal('inkstick.ocl-expression'),
    version: z.literal(1),
    oclVersion: z.literal('2.3.1'),
    expression: node,
  })
  .strict();
const problem = (
  code: string,
  message: string,
  path: string,
  category: SemanticDiagnostic['category'] = 'malformed-transport',
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      path,
      message,
      hint: 'Supply finite passive inkstick.ocl-expression version1data for OCL2.3.1;opaque model bodies are not executable expressions.',
    },
  ]);
export function parseNativeOclExpression(
  input: unknown,
  options: { readonly maxNodes?: number; readonly maxDepth?: number; readonly consumeWork?: () => void } = {},
): NativeOclExpressionDocument {
  const consumeWork = nativeWorkConsumer(options.consumeWork);
  const maxNodes = options.maxNodes ?? 10000,
    maxDepth = options.maxDepth ?? 64;
  if (
    !Number.isSafeInteger(maxNodes) ||
    maxNodes < 1 ||
    !Number.isSafeInteger(maxDepth) ||
    maxDepth < 1 ||
    maxDepth > 128
  )
    throw problem(
      'invalid-ocl-expression-budget',
      'OCL transport needs positive finite node/depth budgets;depth cannot exceed128.',
      '/options',
    );
  // Traverse descriptors before cloning or invoking the recursive schema. This
  // preserves physical JSON paths while rejecting accessors, cycles and over-budget trees.
  const value = readSemanticJson(input),
    active = new Set<object>(),
    stack: { value: unknown; depth: number; path: string; leave?: boolean }[] = [
      { value, depth: 0, path: '' },
    ];
  let count = 0;
  while (stack.length) {
    const f = stack.pop()!;
    if (f.leave) {
      active.delete(f.value as object);
      continue;
    }
    consumeWork?.();
    if (++count > maxNodes)
      throw problem(
        'ocl-expression-node-budget-exhausted',
        'Expression data exceeds its ' + maxNodes + '-node budget.',
        f.path,
        'inconclusive',
      );
    if (f.depth > maxDepth)
      throw problem(
        'ocl-expression-depth-budget-exhausted',
        'Expression data exceeds its ' + maxDepth + '-depth budget.',
        f.path,
        'inconclusive',
      );
    if (
      f.value === null ||
      typeof f.value === 'boolean' ||
      (typeof f.value === 'number' && Number.isFinite(f.value))
    )
      continue;
    if (typeof f.value === 'string') {
      if (f.value.length > 65536)
        throw problem(
          'ocl-expression-literal-limit',
          'Expression literals are limited to65536characters.',
          f.path,
          'inconclusive',
        );
      continue;
    }
    if (!f.value || typeof f.value !== 'object')
      throw problem('non-passive-ocl-expression', 'Expression data contains a non-JSON value.', f.path);
    if (active.has(f.value))
      throw problem('cyclic-ocl-expression', 'Expression data contains a cycle.', f.path);
    if (
      !Array.isArray(f.value) &&
      Object.getPrototypeOf(f.value) !== Object.prototype &&
      Object.getPrototypeOf(f.value) !== null
    )
      throw problem('non-passive-ocl-expression', 'Expression objects must be plain JSON records.', f.path);
    if (Object.getOwnPropertySymbols(f.value).length)
      throw problem('non-passive-ocl-expression', 'Expression objects cannot contain symbol fields.', f.path);
    active.add(f.value);
    stack.push({ ...f, leave: true });
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(f.value))) {
      if (Array.isArray(f.value) && k === 'length') continue;
      if (
        !d.enumerable ||
        (Array.isArray(f.value) && (!/^(0|[1-9]\d*)$/.test(k) || Number(k) >= f.value.length))
      )
        throw problem(
          'non-passive-ocl-expression',
          'Expression data cannot contain hidden or non-JSON array fields.',
          f.path + '/' + k,
        );
      if (!('value' in d))
        throw problem(
          'non-passive-ocl-expression',
          'Expression data cannot contain getters or setters.',
          f.path + '/' + k,
        );
      stack.push({
        value: d.value,
        depth: f.depth + 1,
        path: f.path + '/' + k.replaceAll('~', '~0').replaceAll('/', '~1'),
      });
    }
  }
  const copy = JSON.parse(JSON.stringify(value));
  if (copy && typeof copy === 'object' && copy.oclVersion !== undefined && copy.oclVersion !== '2.3.1')
    throw problem(
      'unsupported-ocl-version',
      'Only the pinned OCL2.3.1native evaluation profile is implemented.',
      '/oclVersion',
      'unsupported-capability',
    );
  const parsed = document.safeParse(copy);
  if (!parsed.success)
    throw problem(
      'invalid-ocl-expression',
      parsed.error.issues.map((i) => i.message).join('; '),
      '/expression',
    );
  return immutableData(parsed.data);
}
