import { pathToFileURL } from 'node:url';
import { NativeConditionalIndex, NativeLoopIndex, nativePrimitiveTypesLibrary } from '@inkstick/core';
import { parcelActivityModel } from './parcel-activity-inspection.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
const labelPin = (id, metaclass = 'OutputPin') =>
  record(id, metaclass, { type: refs('ParcelLabel'), isUnique: [false] });

function structuredModel(umlVersion, metaclass, structure) {
  const model = parcelActivityModel(umlVersion);
  const { elements } = model.resources[0];
  elements.find(item => item.id === 'dispatch').properties.packagedElement.push({ ref: 'ParcelLabel' });
  elements.find(item => item.id === 'sort').properties.structuredNode = refs('scan');
  const scan = elements.find(item => item.id === 'scan');
  Object.assign(scan, { metaclass, properties: structure });
  elements.push(record('ParcelLabel', 'Class', { name: ['ParcelLabel'] }));
  const library = nativePrimitiveTypesLibrary(umlVersion);
  model.resources.push(library.resource);
  elements.push(record('hasLabel', 'OutputPin', { type: [library.types.Boolean], isUnique: [false] }));
  elements.push(record('verify', 'OpaqueAction', { name: ['Check barcode'], outputValue: refs('hasLabel') }));
  elements.push(record('refresh', 'OpaqueAction', { name: ['Read label'], outputValue: refs('readLabel') }));
  elements.push(labelPin('readLabel'), labelPin('labelResult'));
  return model;
}

export function parcelLoopModel(umlVersion = '2.5.1') {
  const model = structuredModel(umlVersion, 'LoopNode', {
    node: refs('verify', 'refresh'), test: refs('verify'), bodyPart: refs('refresh'), decider: refs('hasLabel'),
    loopVariableInput: refs('initialLabel'), loopVariable: refs('currentLabel'),
    bodyOutput: refs('readLabel'), result: refs('labelResult'), isTestedFirst: [true],
  });
  model.resources[0].elements.push(labelPin('initialLabel', 'InputPin'), labelPin('currentLabel'));
  return model;
}

export function parcelConditionalModel(umlVersion = '2.5.1') {
  const model = structuredModel(umlVersion, 'ConditionalNode', {
    node: refs('verify', 'refresh'), clause: refs('hasLabelClause'), result: refs('labelResult'),
  });
  model.resources[0].elements.push(record('hasLabelClause', 'Clause', {
    test: refs('verify'), body: refs('refresh'), decider: refs('hasLabel'), bodyOutput: refs('readLabel'),
  }));
  return model;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const loop = parcelLoopModel();
  const conditional = parcelConditionalModel();
  const result = process.argv.includes('--loop-model') ? loop
    : process.argv.includes('--conditional-model') ? conditional
      : { loops: new NativeLoopIndex(loop).inspect(), conditionals: new NativeConditionalIndex(conditional).inspect() };
  console.log(JSON.stringify(result, null, 2));
}
