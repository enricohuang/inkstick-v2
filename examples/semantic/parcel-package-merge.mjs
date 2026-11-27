import { pathToFileURL } from 'node:url';
import { inspectNativeDocument } from '@inkstick/core';

export const parcelMergeUri = 'urn:example:parcel-merge';
export const parcelRef = ref => ({ resource: parcelMergeUri, ref });
const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
export const parcelTraitRequest = [{ receiving: parcelRef('publicCapacity'), merged: parcelRef('internalCapacity') }];

export function parcelMergeModel() {
  return {
    format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [{
      uri: parcelMergeUri,
      elements: [
        record('Dispatch', 'Package', { name: ['Dispatch'], packageMerge: refs('mergeRouting'), packagedElement: refs('Route') }),
        record('Routing', 'Package', { name: ['Routing'], packagedElement: refs('LocalRoute') }),
        record('mergeRouting', 'PackageMerge', { mergedPackage: refs('Routing') }),
        record('Route', 'Class', { name: ['Route'], ownedAttribute: refs('publicCapacity') }),
        record('LocalRoute', 'Class', { name: ['Route'], ownedAttribute: refs('internalCapacity') }),
        record('publicCapacity', 'Property', {
          name: ['capacity'], visibility: ['public'], isReadOnly: [true], lowerValue: refs('minimum'), upperValue: refs('maximum'),
        }),
        record('internalCapacity', 'Property', {
          name: ['capacity'], visibility: ['private'], isDerived: [true], isOrdered: [true], upperValue: refs('noLimit'),
        }),
        record('minimum', 'LiteralInteger', { value: [{ integer: '2' }] }),
        record('maximum', 'LiteralUnlimitedNatural', { value: [{ integer: '10' }] }),
        record('noLimit', 'LiteralUnlimitedNatural', { value: [{ unlimited: '*' }] }),
      ],
    }],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelMergeModel();
  if (process.argv.includes('--model')) {
    console.log(JSON.stringify(model, null, 2));
  } else {
    const view = inspectNativeDocument(model, { packageMergeTraits: parcelTraitRequest });
    console.log(JSON.stringify(view.packageMergeTraits[0], null, 2));
  }
}
