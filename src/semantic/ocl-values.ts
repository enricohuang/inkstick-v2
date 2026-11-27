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
