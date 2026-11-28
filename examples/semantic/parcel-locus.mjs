import { pathToFileURL } from 'node:url';
import { NativeFumlLocusEvaluator } from '@inkstick/core';
import { parcelLiteralModel, parcelLiteralRef, parcelLiteralRequest, parcelPrimitiveTypes } from './parcel-literals.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
export const parcelLocusRef = parcelLiteralRef;
export const parcelLocusRequest = {
  ...parcelLiteralRequest, locus: { identifier: 'receiving' },
  values: ['itemValue', 'registrationValue'].map(parcelLocusRef),
};

export function parcelLocusModel() {
  const model = parcelLiteralModel();
  const { elements } = model.resources[0];
  elements[0].properties.packagedElement.push(...refs(
    'Parcel', 'Register', 'item', 'registration', 'itemValue', 'registrationValue',
  ));
  elements.push(
    record('Parcel', 'Class', { name: ['Parcel'], ownedAttribute: refs('labels') }),
    record('labels', 'Property', { name: ['labels'], type: [parcelPrimitiveTypes.types.String] }),
    record('Register', 'Activity', { name: ['Register parcel'] }),
    record('item', 'InstanceSpecification', { classifier: refs('Parcel'), slot: refs('trackingLabel') }),
    record('trackingLabel', 'Slot', { definingFeature: refs('labels'), value: refs('labelValue') }),
    record('labelValue', 'LiteralString', { value: ['Parcel 代碼 205'] }),
    record('registration', 'InstanceSpecification', { classifier: refs('Register') }),
    record('itemValue', 'InstanceValue', { instance: refs('item') }),
    record('registrationValue', 'InstanceValue', { instance: refs('registration') }),
  );
  return model;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelLocusModel();
  const { values, ...environment } = parcelLocusRequest;
  const result = process.argv.includes('--model') ? model
    : process.argv.includes('--request') ? parcelLocusRequest
      : new NativeFumlLocusEvaluator(model, environment).evaluateMany(values);
  console.log(JSON.stringify(result, null, 2));
}
