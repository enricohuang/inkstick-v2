import { pathToFileURL } from 'node:url';
import { NativeFumlValueEvaluator } from '@inkstick/core';
import { parcelLiteralModel, parcelLiteralRef, parcelLiteralRequest, parcelPrimitiveTypes } from './parcel-literals.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
export const parcelValueRequest = {
  ...parcelLiteralRequest, values: [parcelLiteralRef('scanningRecord'), parcelLiteralRef('priorityValue')],
};

export function parcelValueModel() {
  const model = parcelLiteralModel();
  const { elements } = model.resources[0];
  elements[0].properties.packagedElement.push(...refs(
    'Mark', 'ScannedMark', 'received', 'scanningRecord', 'Handling', 'priorityValue',
  ));
  elements.push(
    record('Mark', 'DataType', { name: ['Mark'], ownedAttribute: refs('scans') }),
    record('ScannedMark', 'DataType', { name: ['ScannedMark'], generalization: refs('baseMark') }),
    record('baseMark', 'Generalization', { general: refs('Mark') }),
    record('scans', 'Property', {
      name: ['scans'], type: [parcelPrimitiveTypes.types.String], upperValue: refs('anyScans'), isOrdered: [true],
    }),
    record('anyScans', 'LiteralUnlimitedNatural', { value: [{ unlimited: '*' }] }),
    record('received', 'InstanceSpecification', { classifier: refs('ScannedMark'), slot: refs('observedScans') }),
    record('observedScans', 'Slot', { definingFeature: refs('scans'), value: refs('barcode', 'missing', 'weight') }),
    record('barcode', 'LiteralString', { value: ['barcode present'] }),
    record('missing', 'LiteralNull', {}),
    record('weight', 'LiteralString', { value: ['weight recorded'] }),
    record('scanningRecord', 'InstanceValue', { instance: refs('received') }),
    record('Handling', 'Enumeration', { name: ['Handling'], ownedLiteral: refs('priority') }),
    record('priority', 'EnumerationLiteral', { name: ['Priority'] }),
    record('priorityValue', 'InstanceValue', { instance: refs('priority') }),
  );
  return model;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelValueModel();
  const { values, ...environment } = parcelValueRequest;
  const result = process.argv.includes('--model') ? model
    : process.argv.includes('--request') ? parcelValueRequest
      : new NativeFumlValueEvaluator(model, environment).evaluateMany(values);
  console.log(JSON.stringify(result, null, 2));
}
