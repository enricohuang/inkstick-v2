import { pathToFileURL } from 'node:url';
import { NativeInstanceIndex, nativePrimitiveTypesLibrary, parseUmlModelJson } from '@inkstick/core';

export function checklistModel(umlVersion = '2.5.1') {
  const library = nativePrimitiveTypesLibrary(umlVersion);
  return {
    format: 'inkstick.uml-model', version: 1, umlVersion,
    resources: [{
      uri: 'urn:example:checklist-slots',
      elements: [
        { id: 'Checklist', metaclass: 'Class', properties: { ownedAttribute: [{ ref: 'steps' }] } },
        { id: 'steps', metaclass: 'Property', properties: {
          type: [library.types.String], isOrdered: [true], isUnique: [false], upperValue: [{ ref: 'Maximum' }],
        } },
        { id: 'Maximum', metaclass: 'LiteralUnlimitedNatural', properties: { value: [{ unlimited: '*' }] } },
        { id: 'OpenStore', metaclass: 'InstanceSpecification', properties: {
          classifier: [{ ref: 'Checklist' }], slot: [{ ref: 'OpenSteps' }],
        } },
        { id: 'OpenSteps', metaclass: 'Slot', properties: {
          definingFeature: [{ ref: 'steps' }], value: [{ ref: 'LightsOn' }, { ref: 'Unlock' }, { ref: 'LightsCheck' }],
        } },
        { id: 'LightsOn', metaclass: 'LiteralString', properties: { value: ['Check lights'] } },
        { id: 'Unlock', metaclass: 'LiteralString', properties: { value: ['Unlock doors'] } },
        { id: 'LightsCheck', metaclass: 'LiteralString', properties: { value: ['Check lights'] } },
      ],
    }, library.resource],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const instances = new NativeInstanceIndex(parseUmlModelJson(checklistModel()));
  instances.assertInstances();
  for (const slot of instances.inspect().primitiveSlots) {
    console.log(`${slot.cardinality} steps`);
    for (const { value } of slot.values) console.log(value.value);
  }
}
