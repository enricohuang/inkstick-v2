import type { FumlValue, FumlValueMethod, MutableFumlFeatureValue } from './fuml-values.js';
import type { NativeReferenceRelations } from '../semantic/relations.js';
import type { UmlModelIdentity } from '../semantic/ownership.js';
import type { UmlModelElement } from '../semantic/resources.js';
export interface FumlStructuredNode {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
/**
 * fUML 1.4 §8.6.2.11 initializes the actual StructuralFeatures through
 * each Type's owned members and then follows the generalization chain.
 * Slots fill the initialized feature values after this traversal.
 */
export function initializeFumlStructuredValue(options: {
  features: MutableFumlFeatureValue[];
  initialTypes: readonly FumlStructuredNode[];
  viaReference: boolean;
  object: boolean;
  context: FumlStructuredNode;
  relations: NativeReferenceRelations;
  node: (ref: UmlModelIdentity) => FumlStructuredNode;
  is: (n: FumlStructuredNode, type: string) => boolean;
  spend: (n: FumlStructuredNode) => void;
  call: (n: FumlStructuredNode, method: FumlValueMethod) => void;
}) {
  const { features, initialTypes, viaReference, object, context, relations, node, is, spend, call } = options;
  const sorted = (ids: readonly UmlModelIdentity[]) =>
    [...ids].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));

  const byFeature = new Map(features.map((f) => [key(f.feature), f]));
  const set = (feature: UmlModelIdentity, values: FumlValue[]) => {
    if (viaReference) call(context, 'Reference.setFeatureValue');
    call(context, 'CompoundValue.setFeatureValue');
    call(context, 'CompoundValue.getFeatureValue');
    for (const entry of features) {
      spend(context);
      if (key(entry.feature) === key(feature)) break;
    }
    let entry = byFeature.get(key(feature));
    if (!entry) {
      entry = { feature, values, position: '0' };
      features.push(entry);
      byFeature.set(key(feature), entry);
    } else entry.values = values;
  };
  call(context, 'StructuredValue.createFeatureValues');
  call(context, 'StructuredValue.addFeatureValues');
  if (object) {
    if (viaReference) call(context, 'Reference.getTypes');
    call(context, 'Object.getTypes');
  } else call(context, 'DataValue.getTypes');
  const pending = [...initialTypes].reverse();
  while (pending.length) {
    const current = pending.pop()!;
    call(current, 'StructuredValue.addFeatureValuesForType');
    for (const memberId of sorted(relations.referenceSet(current.identity, 'ownedMember'))) {
      const member = node(memberId);
      spend(member);
      if (is(member, 'StructuralFeature')) {
        call(current, 'StructuredValue.getValues');
        set(member.identity, []);
      }
    }
    const generals = new Map<string, UmlModelIdentity>();
    for (const gen of relations.referenceSet(current.identity, 'generalization')) {
      spend(node(gen));
      for (const parent of relations.referenceSet(gen, 'general')) {
        spend(node(parent));
        generals.set(key(parent), parent);
      }
    }
    for (const parent of sorted([...generals.values()]).reverse()) pending.push(node(parent));
  }
  return set;
}
