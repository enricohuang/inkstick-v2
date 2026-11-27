import { pathToFileURL } from 'node:url';
import { nativePrimitiveTypesLibrary, NativeFumlLiteralEvaluator } from '@inkstick/core';

export const parcelLiteralsResource = 'urn:example:parcel-literals';
export const parcelLiteralRef = ref => ({ resource: parcelLiteralsResource, ref });
export const parcelPrimitiveTypes = nativePrimitiveTypesLibrary('2.5.1');

export function parcelLiteralModel() {
  const values = [
    { id: 'tracked', metaclass: 'LiteralBoolean', properties: { value: [true] } },
    { id: 'trackingNumber', metaclass: 'LiteralInteger', properties: { value: [{ integer: '9007199254740993' }] } },
    { id: 'variance', metaclass: 'LiteralReal', properties: { value: [{ real: '4.25e-7' }] } },
    { id: 'label', metaclass: 'LiteralString', properties: { value: ['Priority parcel'] } },
    { id: 'storageLimit', metaclass: 'LiteralUnlimitedNatural', properties: { value: [{ unlimited: '*' }] } },
    { id: 'optionalRecord', metaclass: 'LiteralNull', properties: {} },
  ];
  return {
    format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [
      {
        uri: parcelLiteralsResource,
        elements: [{ id: 'parcel', metaclass: 'Package', properties: {
          name: ['Parcel values'], packagedElement: values.map(({ id }) => ({ ref: id })),
        } }, ...values],
      },
      parcelPrimitiveTypes.resource,
    ],
  };
}

export const parcelLiteralRequest = {
  profile: 'fuml-1.4', builtInTypes: Object.values(parcelPrimitiveTypes.types),
  values: ['tracked', 'trackingNumber', 'variance', 'label', 'storageLimit', 'optionalRecord'].map(parcelLiteralRef),
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelLiteralModel();
  const { values, ...environment } = parcelLiteralRequest;
  const result = process.argv.includes('--model') ? model
    : process.argv.includes('--request') ? parcelLiteralRequest
      : new NativeFumlLiteralEvaluator(model, environment).evaluateMany(values);
  console.log(JSON.stringify(result, null, 2));
}
