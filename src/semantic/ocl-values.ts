import { immutableData } from './immutable.js';
import { SemanticDataError } from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
export interface NativeOclType {
  readonly kind: 'type';
  readonly domain: 'metamodel' | 'ocl';
  readonly name: string;
}
export type NativeOclScalar =
  | { readonly kind: 'boolean'; readonly value: boolean }
  | { readonly kind: 'integer'; readonly value: string }
  | { readonly kind: 'string'; readonly value: string }
  | { readonly kind: 'enumeration'; readonly type: string; readonly literal: string }
  | { readonly kind: 'element'; readonly identity: UmlModelIdentity; readonly view?: NativeOclType }
  | NativeOclType
  | { readonly kind: 'null' }
  | { readonly kind: 'invalid'; readonly reason: string };
export type NativeOclCollectionKind = 'Set' | 'OrderedSet' | 'Sequence' | 'Bag';
export interface NativeOclCollection {
  readonly kind: 'collection';
  readonly collectionKind: NativeOclCollectionKind;
  readonly elements: readonly NativeOclValue[];
  readonly orderKnown: boolean;
}
export type NativeOclValue = NativeOclScalar | NativeOclCollection;
export const oclNull = immutableData({ kind: 'null' } as const);
export const oclBoolean = (value: boolean): NativeOclScalar => immutableData({ kind: 'boolean', value });
export const oclInteger = (value: string | number): NativeOclScalar =>
  immutableData({ kind: 'integer', value: BigInt(value).toString() });
export const oclInvalid = (reason: string): NativeOclScalar => immutableData({ kind: 'invalid', reason });
export const oclUnsupported = (code: string, message: string, path = '/expression'): SemanticDataError =>
  new SemanticDataError([
    {
      severity: 'error',
      category: 'unsupported-capability',
      code,
      path,
      message,
      hint: 'Keep this required OCL/native capability open;no JavaScript or empty/true substitute is evaluated.',
    },
  ]);
// OCL 2.3.1 §11.3.1 gives scalar equality its null and invalid behavior.
// Object comparisons use actual identity, including through cast projections.
export function oclEqual(a: NativeOclValue, b: NativeOclValue): NativeOclScalar {
  if (a.kind === 'invalid' || b.kind === 'invalid') return oclInvalid('Equality has an invalid operand.');
  if (a.kind === 'null' || b.kind === 'null') return oclBoolean(a.kind === b.kind);
  if (a.kind === 'collection' || b.kind === 'collection')
    throw oclUnsupported(
      'ocl-collection-equality-unavailable',
      'Complete collection equality is not implemented in this native OCL core.',
    );
  if (a.kind !== b.kind) return oclBoolean(false);
  switch (a.kind) {
    case 'boolean':
      return oclBoolean(a.value === (b as typeof a).value);
    case 'integer':
      return oclBoolean(BigInt(a.value) === BigInt((b as typeof a).value));
    case 'string':
      return oclBoolean(a.value === (b as typeof a).value);
    case 'enumeration':
      return oclBoolean(a.type === (b as typeof a).type && a.literal === (b as typeof a).literal);
    case 'type':
      return oclBoolean(a.domain === (b as typeof a).domain && a.name === (b as typeof a).name);
    case 'element': {
      const other = (b as typeof a).identity;
      return oclBoolean(a.identity.resource === other.resource && a.identity.ref === other.ref);
    }
  }
}
export function oclCollection(
  collectionKind: NativeOclCollectionKind,
  values: readonly NativeOclValue[],
  orderKnown = true,
  spend: () => void = () => {},
): NativeOclValue {
  const elements: NativeOclValue[] = [],
    seen = new Set<string>();
  let compound = false;
  for (const value of values) {
    spend();
    if (value.kind === 'invalid') return oclInvalid('A collection cannot contain invalid values.');
    if (collectionKind === 'Set' || collectionKind === 'OrderedSet') {
      if (value.kind === 'collection' || compound) {
        for (const previous of elements) {
          spend();
          oclEqual(previous, value);
        }
        compound = true;
      } else {
        const normalized =
            value.kind === 'integer'
              ? { kind: value.kind, value: BigInt(value.value).toString() }
              : value.kind === 'element'
                ? {
                    kind: value.kind,
                    identity: { resource: value.identity.resource, ref: value.identity.ref },
                  }
                : value,
          k = JSON.stringify(normalized);
        if (seen.has(k)) continue;
        seen.add(k);
      }
    }
    elements.push(value);
  }
  return immutableData({
    kind: 'collection',
    collectionKind,
    elements,
    orderKnown: collectionKind === 'Set' || collectionKind === 'Bag' ? true : orderKnown,
  });
}
// OCL 2.3.1 §11.5.4 and its Boolean truth tables permit a determining
// Boolean operand to mask an undefined operand.
export function oclLogical(
  operation: 'and' | 'or' | 'implies' | 'not',
  a: NativeOclValue,
  b?: NativeOclValue,
): NativeOclScalar {
  const legal = (v: NativeOclValue | undefined) =>
    v !== undefined && ['boolean', 'null', 'invalid'].includes(v.kind);
  if (!legal(a) || (operation !== 'not' && !legal(b)))
    return oclInvalid('A Boolean operation has a non-Boolean operand.');
  const is = (v: NativeOclValue | undefined, t: boolean) => v?.kind === 'boolean' && v.value === t;
  if (operation === 'not')
    return a.kind === 'boolean'
      ? oclBoolean(!a.value)
      : oclInvalid('not has a null or invalid Boolean operand.');
  if (operation === 'and' && (is(a, false) || is(b, false))) return oclBoolean(false);
  if (operation === 'or' && (is(a, true) || is(b, true))) return oclBoolean(true);
  if (operation === 'implies' && (is(a, false) || is(b, true))) return oclBoolean(true);
  if (a.kind !== 'boolean' || b?.kind !== 'boolean')
    return oclInvalid('The Boolean operation has a null or invalid operand.');
  return oclBoolean(
    operation === 'and' ? a.value && b.value : operation === 'or' ? a.value || b.value : !a.value || b.value,
  );
}
export function oclCollectionSource(value: NativeOclValue, arrow: boolean): NativeOclValue {
  if (value.kind === 'collection' || value.kind === 'invalid') return value;
  if (!arrow)
    return oclInvalid('A collection operation needs a collection source or explicit arrow promotion.');
  return oclCollection(value.kind === 'null' ? 'Bag' : 'Set', value.kind === 'null' ? [] : [value]);
}
/** An internal ordered-membership projection is not a complete final OCL value. */
export function oclOrderComplete(value: NativeOclValue): boolean {
  return value.kind !== 'collection' || (value.orderKnown && value.elements.every(oclOrderComplete));
}
/** collect is collectNested followed by recursive flatten,with source-kind order. */
export function oclCollect(
  source: NativeOclCollection,
  values: readonly NativeOclValue[],
  spend: () => void,
): NativeOclValue {
  const ordered = source.collectionKind === 'Sequence' || source.collectionKind === 'OrderedSet',
    elements: NativeOclValue[] = [],
    stack = [...values].reverse();
  let known = source.orderKnown;
  while (stack.length) {
    spend();
    const value = stack.pop()!;
    if (value.kind === 'invalid') return value;
    if (value.kind === 'collection') {
      if (
        ordered &&
        (!value.orderKnown ||
          (value.elements.length > 1 && (value.collectionKind === 'Set' || value.collectionKind === 'Bag')))
      )
        known = false;
      for (let i = value.elements.length - 1; i >= 0; i--) stack.push(value.elements[i]!);
    } else elements.push(value);
  }
  return oclCollection(ordered ? 'Sequence' : 'Bag', elements, known, spend);
}
