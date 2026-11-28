import { pathToFileURL } from 'node:url';
import { NativeFumlActivityExecutor } from '@inkstick/core';
import { parcelLiteralModel, parcelLiteralRef, parcelLiteralRequest, parcelPrimitiveTypes } from './parcel-literals.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties = {}) => ({ id, metaclass, properties });
export const executionRef = parcelLiteralRef;
export const parcelExecutionOptions = {
  profile: 'fuml-1.4', builtInTypes: parcelLiteralRequest.builtInTypes,
  locus: { identifier: 'intake' }, edgeTakePolicy: 'pdf-1.4-noarg', maxTraceEvents: 2048,
};
export const parcelInputs = [{ parameter: executionRef('provided'), values: [executionRef('trackingNumber')] }];
export const parcelExecutionRequest = {
  ...parcelExecutionOptions, behavior: executionRef('Receive'), inputs: parcelInputs,
};

export function parcelExecutionModel() {
  const model = parcelLiteralModel();
  const elements = model.resources[0].elements;
  elements[0].properties.packagedElement.push(...refs('Receive', 'instance', 'activate'));
  const type = [parcelPrimitiveTypes.types.Integer];
  elements.push(
    record('Receive', 'Activity', {
      name: ['Receive parcel'], ownedParameter: refs('provided', 'labelReceipt', 'stockReceipt'),
      node: refs('input', 'duplicate', 'labelOutput', 'stock', 'start', 'end'),
      edge: refs('provide', 'printLabel', 'recordStock', 'markReady'),
    }),
    record('instance', 'InstanceSpecification', { classifier: refs('Receive') }),
    record('activate', 'InstanceValue', { instance: refs('instance') }),
    record('provided', 'Parameter', { type }),
    record('labelReceipt', 'Parameter', { type, direction: ['out'] }),
    record('stockReceipt', 'Parameter', { type, direction: ['return'] }),
    record('input', 'ActivityParameterNode', { parameter: refs('provided'), type }),
    record('labelOutput', 'ActivityParameterNode', { parameter: refs('labelReceipt'), type }),
    record('stock', 'ActivityParameterNode', { parameter: refs('stockReceipt'), type }),
    record('duplicate', 'ForkNode'),
    record('start', 'InitialNode'),
    record('end', 'FlowFinalNode'),
    record('provide', 'ObjectFlow', { source: refs('input'), target: refs('duplicate') }),
    record('printLabel', 'ObjectFlow', { source: refs('duplicate'), target: refs('labelOutput') }),
    record('recordStock', 'ObjectFlow', { source: refs('duplicate'), target: refs('stock') }),
    record('markReady', 'ControlFlow', { source: refs('start'), target: refs('end') }),
  );
  return model;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelExecutionModel();
  if (process.argv.includes('--model')) {
    console.log(JSON.stringify(model, null, 2));
  } else if (process.argv.includes('--request')) {
    console.log(JSON.stringify(parcelExecutionRequest, null, 2));
  } else {
    const executor = new NativeFumlActivityExecutor(model, parcelExecutionOptions);
    const result = process.argv.includes('--activate')
      ? executor.activate(executionRef('activate'), parcelInputs)
      : executor.executeBehavior(executionRef('Receive'), parcelInputs);
    console.log(JSON.stringify(result, null, 2));
  }
}
