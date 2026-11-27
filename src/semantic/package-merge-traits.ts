import { z } from 'zod';
import { immutableData } from './immutable.js';
import {
  readSemanticJson,
  semanticReferenceSchema,
  SemanticDataError,
  type UmlModelReference,
} from './resources.js';
export type PackageMergeTraitVersion = '2.2' | '2.5' | '2.5.1';
export interface PackageMergeTraits {
  readonly visibility: 'public' | 'private' | 'protected' | 'package' | null;
  readonly isAbstract?: boolean;
  readonly isFinalSpecialization?: boolean;
  readonly isLeaf?: boolean;
  readonly isDerived?: boolean;
  readonly isStatic?: boolean;
  readonly isUnique?: boolean;
  readonly isReadOnly?: boolean;
  readonly isOrdered?: boolean;
  readonly lower?: string;
  readonly upper?: string | '*';
}
const problem = (
  code: string,
  message: string,
  path: string,
  category:
    | 'invalid-model'
    | 'malformed-transport'
    | 'unsupported-capability'
    | 'inconclusive' = 'malformed-transport',
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      path,
      message,
      hint: 'Use the selected native rule/profile and passive finite data;this projection is not a completed package merge.',
    },
  ]);
/** Options are passive data too;no getter/function/cycle is evaluated by schemas. */
function passive(value: unknown, path: string): void {
  const active = new Set<object>(),
    stack: { value: unknown; path: string; depth: number; leave?: boolean }[] = [
      { value, path, depth: 0 },
    ];
  let count = 0;
  while (stack.length) {
    const f = stack.pop()!;
    if (f.leave) {
      active.delete(f.value as object);
      continue;
    }
    if (++count > 10000 || f.depth > 64 || (typeof f.value === 'string' && f.value.length > 65536))
      throw problem(
        'package-merge-request-budget',
        'Package merge request data exceeded its finite budget.',
        f.path,
        'inconclusive',
      );
    if (
      f.value === null ||
      typeof f.value === 'boolean' ||
      typeof f.value === 'string' ||
      (typeof f.value === 'number' && Number.isFinite(f.value))
    )
      continue;
    if (
      !f.value ||
      typeof f.value !== 'object' ||
      (!Array.isArray(f.value) && ![Object.prototype, null].includes(Object.getPrototypeOf(f.value)))
    )
      throw problem('non-passive-package-merge-data', 'Use plain passive JSON records.', f.path);
    if (active.has(f.value))
      throw problem('cyclic-package-merge-data', 'Request data contains a cycle.', f.path);
    if (Object.getOwnPropertySymbols(f.value).length)
      throw problem('non-passive-package-merge-data', 'Symbol fields are not JSON data.', f.path);
    active.add(f.value);
    stack.push({ ...f, leave: true });
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(f.value))) {
      if (Array.isArray(f.value) && k === 'length') continue;
      if (
        !d.enumerable ||
        !('value' in d) ||
        (Array.isArray(f.value) && (!/^(0|[1-9]\d*)$/.test(k) || Number(k) >= f.value.length))
      )
        throw problem(
          'non-passive-package-merge-data',
          'Hidden/accessor/non-JSON array fields are not accepted.',
          f.path + '/' + k,
        );
      stack.push({ value: d.value, path: f.path + '/' + k, depth: f.depth + 1 });
    }
  }
}
const natural = z
    .string()
    .regex(/^\+?\d+$/)
    .transform((v) => BigInt(v).toString()),
  visibility = z.enum(['public', 'private', 'protected', 'package']).nullable();
export interface PackageMergeMultiplicityTraits {
  readonly lower: string;
  readonly upper: string;
  readonly isUnique: boolean;
  readonly isOrdered: boolean;
}
/**
 * UML 2.5.1 §12.2.3.3 combines the lesser lower and greater upper
 * bound. Keep decimal strings exact and treat unlimited as its own case.
 */
export function mergePackageMultiplicityTraits(
  a: PackageMergeMultiplicityTraits,
  b: PackageMergeMultiplicityTraits,
  spend: () => void = () => {},
): PackageMergeMultiplicityTraits {
  passive([a, b], '/packageMergeMultiplicity');
  const schema = z.strictObject({
    lower: natural,
    upper: z.union([natural, z.literal('*')]),
    isUnique: z.boolean(),
    isOrdered: z.boolean(),
  });
  const p = schema.array().length(2).safeParse([a, b]);
  if (!p.success)
    throw problem(
      'invalid-package-merge-bound',
      'Use exact native multiplicity characteristics.',
      '/packageMergeMultiplicity',
    );
  const [x, y] = p.data as [PackageMergeMultiplicityTraits, PackageMergeMultiplicityTraits];
  spend();
  if (x.isUnique !== y.isUnique)
    throw problem(
      'package-merge-unique-mismatch',
      'Matching multiplicities must agree on uniqueness.',
      '/packageMergeMultiplicity/isUnique',
      'invalid-model',
    );
  for (const n of [x, y])
    if (n.upper !== '*' && BigInt(n.upper) < BigInt(n.lower))
      throw problem(
        'invalid-package-merge-bound',
        'An input upper bound is below its lower.',
        '/packageMergeMultiplicity',
        'invalid-model',
      );
  return immutableData({
    lower: BigInt(x.lower) < BigInt(y.lower) ? x.lower : y.lower,
    upper:
      x.upper === '*' || y.upper === '*' ? '*' : BigInt(x.upper) > BigInt(y.upper) ? x.upper : y.upper,
    isUnique: x.isUnique && y.isUnique,
    isOrdered: x.isOrdered || y.isOrdered,
  });
}
const traits = z.strictObject({
  visibility,
  isAbstract: z.boolean().optional(),
  isFinalSpecialization: z.boolean().optional(),
  isLeaf: z.boolean().optional(),
  isDerived: z.boolean().optional(),
  isStatic: z.boolean().optional(),
  isUnique: z.boolean().optional(),
  isReadOnly: z.boolean().optional(),
  isOrdered: z.boolean().optional(),
  lower: natural.optional(),
  upper: z.union([natural, z.literal('*')]).optional(),
});
/**
 * UML 2.5.1 §12.2.3.3 defines the scalar transformations for matched
 * elements. UML 2.2 Infrastructure §11.9.3 has its own rule set, so the
 * source policy checks its characteristic fields before combining them.
 */
export function mergePackageCharacteristics(
  version: PackageMergeTraitVersion,
  kind: 'classifier' | 'property',
  receiving: PackageMergeTraits,
  merged: PackageMergeTraits,
  spend: () => void = () => {},
): PackageMergeTraits {
  if (!['2.2', '2.5', '2.5.1'].includes(version))
    throw problem(
      'package-merge-trait-profile-unavailable',
      'No characteristic policy is pinned for this native version.',
      '/umlVersion',
      'unsupported-capability',
    );
  if (!['classifier', 'property'].includes(kind))
    throw problem(
      'package-merge-trait-kind-unavailable',
      'This characteristic kind is not implemented.',
      '/kind',
      'unsupported-capability',
    );
  passive([receiving, merged], '/packageMergeTraits');
  const parsed = traits.array().length(2).safeParse([receiving, merged]);
  if (!parsed.success)
    throw problem(
      'invalid-package-merge-traits',
      'Supply exact Boolean,visibility and nonnegative integer traits.',
      '/packageMergeTraits',
    );
  const [a, b] = parsed.data as [PackageMergeTraits, PackageMergeTraits],
    modern = version !== '2.2';
  if (!modern && [a, b].some((v) => v.isFinalSpecialization !== undefined || v.isLeaf !== undefined))
    throw problem(
      'package-merge-modern-trait-unavailable',
      'The pinned2.2rules do not adopt modern-only merge transformations.',
      '/packageMergeTraits',
      'unsupported-capability',
    );
  const required =
    kind === 'classifier'
      ? ['isAbstract', ...(modern ? ['isFinalSpecialization', 'isLeaf'] : [])]
      : ['isDerived', 'isStatic', 'isUnique', 'isReadOnly', 'isOrdered', ...(modern ? ['isLeaf'] : [])];
  for (const key of required) {
    spend();
    if (
      typeof a[key as keyof PackageMergeTraits] !== 'boolean' ||
      typeof b[key as keyof PackageMergeTraits] !== 'boolean'
    )
      throw problem(
        'missing-package-merge-trait',
        'The version/kind needs Boolean ' + key + '.',
        '/packageMergeTraits/' + key,
      );
  }
  const allowed = new Set([
    'visibility',
    ...required,
    ...(kind === 'property' ? ['lower', 'upper'] : []),
  ]);
  if ([a, b].some((t) => Object.keys(t).some((k) => !allowed.has(k))))
    throw problem(
      'package-merge-trait-field-unavailable',
      'This field has no selected transformation for the version/kind.',
      '/packageMergeTraits',
      'unsupported-capability',
    );
  const out: Record<string, unknown> = {
    visibility: a.visibility === 'private' && b.visibility === 'private' ? 'private' : 'public',
  };
  if (kind === 'classifier') {
    out.isAbstract = a.isAbstract! && b.isAbstract!;
    if (modern) out.isFinalSpecialization = a.isFinalSpecialization! && b.isFinalSpecialization!;
  } else {
    for (const field of ['isStatic', 'isUnique'] as const) {
      spend();
      if (a[field] !== b[field])
        throw problem(
          field === 'isStatic' ? 'package-merge-static-mismatch' : 'package-merge-unique-mismatch',
          'Matching Properties must agree on ' + field + '.',
          '/packageMergeTraits/' + field,
          'invalid-model',
        );
    }
    if (a.lower === undefined || b.lower === undefined || a.upper === undefined || b.upper === undefined)
      throw problem(
        'missing-package-merge-bound',
        'Property projection requires both exact native bounds.',
        '/packageMergeTraits',
      );
    for (const t of [a, b])
      if (t.upper !== '*' && BigInt(t.upper!) < BigInt(t.lower!))
        throw problem(
          'invalid-package-merge-bound',
          'An input upper bound is below its lower.',
          '/packageMergeTraits',
          'invalid-model',
        );
    spend();
    Object.assign(
      out,
      mergePackageMultiplicityTraits(
        { lower: a.lower, upper: a.upper, isUnique: a.isUnique!, isOrdered: a.isOrdered! },
        { lower: b.lower, upper: b.upper, isUnique: b.isUnique!, isOrdered: b.isOrdered! },
        spend,
      ),
    );
    out.isDerived = a.isDerived! || b.isDerived!;
    out.isStatic = a.isStatic!;
    out.isReadOnly = a.isReadOnly! && b.isReadOnly!;
  }
  if (modern) out.isLeaf = a.isLeaf! && b.isLeaf!;
  spend();
  return immutableData(out as unknown as PackageMergeTraits);
}
/** Source adapter consumes interpreted trait facts,not a falsely admitted2.2model. */
export function source22PackageMergeCharacteristics(
  kind: 'classifier' | 'property',
  receiving: PackageMergeTraits,
  merged: PackageMergeTraits,
  spend?: () => void,
): PackageMergeTraits {
  return mergePackageCharacteristics('2.2', kind, receiving, merged, spend);
}
export interface NativePackageMergeTraitRequest {
  readonly receiving: UmlModelReference;
  readonly merged: UmlModelReference;
}
export interface NativePackageMergeTypeChoice {
  readonly element: UmlModelReference;
  readonly type: UmlModelReference;
}
export interface NativePackageMergeExpansionOptions {
  readonly resourceUri?: string;
  readonly typeChoices?: readonly NativePackageMergeTypeChoice[];
}
export type NativePackageMergeNormalizationOptions = Pick<
  NativePackageMergeExpansionOptions,
  'typeChoices'
>;
export type NativePackageMergeExpansionQuery =
  | UmlModelReference
  | {
      readonly receiving: UmlModelReference;
      readonly mode?: 'copy' | 'normalize';
      readonly typeChoices?: readonly NativePackageMergeTypeChoice[];
    };
const typeChoiceSchema = z.strictObject({
  element: semanticReferenceSchema,
  type: semanticReferenceSchema,
});
export function parseNativePackageMergeExpansionOptions(
  input: unknown,
): NativePackageMergeExpansionOptions {
  const data = readSemanticJson(input);
  passive(data, '/options');
  const p = z
    .strictObject({
      resourceUri: z.string().optional(),
      typeChoices: z.array(typeChoiceSchema).optional(),
    })
    .safeParse(data);
  if (!p.success)
    throw problem(
      'invalid-package-merge-expansion-options',
      'Use passive resourceUri/typeChoices options.',
      '/options',
    );
  if ((p.data.typeChoices?.length ?? 0) > 64)
    throw problem(
      'package-merge-type-choice-limit',
      'At most 64 explicit type choices are evaluated per expansion.',
      '/options/typeChoices',
      'inconclusive',
    );
  return immutableData(p.data);
}
/** Rich query envelopes are additive;the legacy reference parser stays strict. */
export function parseNativePackageMergeExpansionQueries(
  input: unknown,
): readonly NativePackageMergeExpansionQuery[] {
  const data = readSemanticJson(input);
  passive(data, '/options/packageMergeExpansions');
  const p = z
    .array(
      z.union([
        semanticReferenceSchema,
        z.strictObject({
          receiving: semanticReferenceSchema,
          mode: z.enum(['copy', 'normalize']).optional(),
          typeChoices: z.array(typeChoiceSchema).optional(),
        }),
      ]),
    )
    .safeParse(data);
  if (!p.success)
    throw problem(
      'invalid-package-merge-expansion-requests',
      'Supply Package references or {receiving,mode?,typeChoices?} query envelopes.',
      '/options/packageMergeExpansions',
    );
  if (p.data.length > 64)
    throw problem(
      'package-merge-expansion-request-limit',
      'At most 64 explicit expansion requests are evaluated.',
      '/options/packageMergeExpansions',
      'inconclusive',
    );
  for (const q of p.data)
    if ('receiving' in q) parseNativePackageMergeExpansionOptions({ typeChoices: q.typeChoices ?? [] });
  return immutableData(p.data);
}
/** Explicit copied-package queries share the passive guard and finite cap. */
export function parseNativePackageMergeExpansionRequests(input: unknown): readonly UmlModelReference[] {
  const data = readSemanticJson(input);
  passive(data, '/options/packageMergeExpansions');
  const p = z.array(semanticReferenceSchema).safeParse(data);
  if (!p.success)
    throw problem(
      'invalid-package-merge-expansion-requests',
      'Supply native receiving Package references.',
      '/options/packageMergeExpansions',
    );
  if (p.data.length > 64)
    throw problem(
      'package-merge-expansion-request-limit',
      'At most 64 explicit receiving packages are expanded per request.',
      '/options/packageMergeExpansions',
      'inconclusive',
    );
  return immutableData(p.data);
}
export function parseNativePackageMergeTraitRequests(
  input: unknown,
): readonly NativePackageMergeTraitRequest[] {
  const data = readSemanticJson(input);
  passive(data, '/options/packageMergeTraits');
  const p = z
    .array(z.strictObject({ receiving: semanticReferenceSchema, merged: semanticReferenceSchema }))
    .safeParse(data);
  if (!p.success)
    throw problem(
      'invalid-package-merge-trait-requests',
      'Supply an array of {receiving:{resource,ref},merged:{resource,ref}} pairs.',
      '/options/packageMergeTraits',
    );
  if (p.data.length > 64)
    throw problem(
      'package-merge-trait-request-limit',
      'At most 64 explicit pairs are analyzed per request.',
      '/options/packageMergeTraits',
      'inconclusive',
    );
  return immutableData(p.data);
}
