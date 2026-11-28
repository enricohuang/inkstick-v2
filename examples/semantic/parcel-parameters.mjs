import { pathToFileURL } from 'node:url';
import { NativeFumlExecutionParameters, NativeFumlLiteralEvaluator } from '@inkstick/core';
import { parcelLiteralModel, parcelLiteralRef, parcelLiteralRequest } from './parcel-literals.mjs';

export const parcelParameterRef = parcelLiteralRef;
export const parcelParameterOptions = { profile: 'fuml-1.4' };
export function parcelParameterModel() {
  const model = parcelLiteralModel();
  const { elements } = model.resources[0];
  elements[0].properties.packagedElement.push({ ref: 'register' });
  const parameters = [
    { id: 'provided', direction: 'in' },
    { id: 'handoff', direction: 'inout' },
    { id: 'stored', direction: 'out' },
    { id: 'receipt', direction: 'return' },
    { id: 'internal' },
    { id: 'missing', direction: 'out' },
  ];
  elements.push({
    id: 'register', metaclass: 'Activity', properties: {
      name: ['Register parcel'], ownedParameter: parameters.map(({ id }) => ({ ref: id })),
    },
  });
  for (const { id, direction } of parameters) {
    elements.push({ id, metaclass: 'Parameter', properties: direction ? { direction: [direction] } : {} });
  }
  return model;
}

export function parcelParameterCommands(model) {
  const { values, ...environment } = parcelLiteralRequest;
  const [tracked, reference] = new NativeFumlLiteralEvaluator(model, environment).evaluateMany(values.slice(0, 2))
    .map(result => result.value);
  return [
    { op: 'set', parameter: parcelParameterRef('provided'), values: [reference] },
    { op: 'set', parameter: parcelParameterRef('stored'), values: [tracked] },
    { op: 'set', parameter: parcelParameterRef('receipt'), values: [reference] },
    { op: 'copy', parameter: parcelParameterRef('receipt') },
    { op: 'outputs' },
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelParameterModel();
  const service = new NativeFumlExecutionParameters(model, parcelParameterOptions);
  console.log(JSON.stringify(service.apply(parcelParameterCommands(model)), null, 2));
}
