import { pathToFileURL } from 'node:url';
import { NativePinIndex } from '@inkstick/core';
import { parcelActivityModel, parcelActivityRef } from './parcel-activity-inspection.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
export const parcelNodeRequests = ['allActions', 'allOwnedNodes', 'sourceNodes', 'targetNodes']
  .map(query => ({ node: parcelActivityRef('scan'), query }));

export function parcelActionModel(umlVersion = '2.5.1') {
  const model = parcelActivityModel(umlVersion);
  const { elements } = model.resources[0];
  const sort = elements.find(item => item.id === 'sort');
  sort.properties.structuredNode = refs('scan');
  const scan = elements.find(item => item.id === 'scan');
  scan.metaclass = 'StructuredActivityNode';
  scan.properties = {
    name: ['Scan barcode'], node: refs('decode'), edge: refs('load', 'store'),
    structuredNodeInput: refs('label'), structuredNodeOutput: refs('address'),
  };
  elements.push(
    record('decode', 'OpaqueAction', {
      name: ['Decode address'], inputValue: refs('raw'), outputValue: refs('parsed'),
    }),
    record('label', 'InputPin', { isUnique: [false] }),
    record('address', 'OutputPin', { isUnique: [false] }),
    record('raw', 'InputPin', { isUnique: [false] }),
    record('parsed', 'OutputPin', { isUnique: [false] }),
    record('load', 'ObjectFlow', { source: refs('label'), target: refs('raw') }),
    record('store', 'ObjectFlow', { source: refs('parsed'), target: refs('address') }),
  );
  return model;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelActionModel();
  const index = new NativePinIndex(model);
  const result = process.argv.includes('--model')
    ? model
    : { pins: index.inspect(), nodeQueries: index.queryMany(parcelNodeRequests) };
  console.log(JSON.stringify(result, null, 2));
}
